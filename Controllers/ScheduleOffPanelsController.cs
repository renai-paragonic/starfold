using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using starfold_mobile.Data;
using starfold_mobile.Models.Schedule;

namespace starfold_mobile.Controllers;

// The off-day panel library (e.g. "Sheep management"): build a panel once
// from a phrase, a lettering, a layout and sprites, then pick it for any off
// day. Signed in only.
[Route("schedule/panels"), Authorize]
public class ScheduleOffPanelsController(EzraDbContext db) : Controller
{
    public record ImageChoice(int Id, string Name);
    public record EditModel(ScheduleOffPanel Panel, List<ImageChoice> Images, bool IsNew);

    [HttpGet("")]
    public async Task<IActionResult> Index() =>
        View(await db.ScheduleOffPanels.AsNoTracking().OrderBy(p => p.Phrase).ToListAsync());

    [HttpGet("new")]
    public async Task<IActionResult> New() => await EditView(new ScheduleOffPanel(), isNew: true);

    [HttpPost("new")]
    public async Task<IActionResult> New(ScheduleOffPanel form)
    {
        var panel = new ScheduleOffPanel();
        if (await Apply(form, panel) is string error) return await EditView(form, isNew: true, error);
        db.ScheduleOffPanels.Add(panel);
        await db.SaveChangesAsync();
        TempData["Message"] = $"Added \"{panel.Phrase}\".";
        return RedirectToAction(nameof(Index));
    }

    [HttpGet("{id:int}/edit")]
    public async Task<IActionResult> Edit(int id) =>
        await db.ScheduleOffPanels.FindAsync(id) is { } panel ? await EditView(panel, isNew: false) : NotFound();

    [HttpPost("{id:int}/edit")]
    public async Task<IActionResult> Edit(int id, ScheduleOffPanel form)
    {
        var panel = await db.ScheduleOffPanels.FindAsync(id);
        if (panel is null) return NotFound();
        form.Id = id;
        if (await Apply(form, panel) is string error) return await EditView(form, isNew: false, error);
        await db.SaveChangesAsync();
        TempData["Message"] = $"Saved \"{panel.Phrase}\".";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost("{id:int}/delete")]
    public async Task<IActionResult> Delete(int id)
    {
        var panel = await db.ScheduleOffPanels.FindAsync(id);
        if (panel is null) return NotFound();
        db.ScheduleOffPanels.Remove(panel);
        await db.SaveChangesAsync();
        TempData["Message"] = $"Deleted \"{panel.Phrase}\".";
        return RedirectToAction(nameof(Index));
    }

    // Copies the checked form fields onto the panel, or returns what's wrong.
    private async Task<string?> Apply(ScheduleOffPanel form, ScheduleOffPanel panel)
    {
        var phrase = form.Phrase?.Trim() ?? "";
        if (phrase.Length == 0) return "Give the panel a phrase.";
        if (phrase.Length > ScheduleOffPanel.MaxPhraseLength) return $"Keep the phrase to {ScheduleOffPanel.MaxPhraseLength} characters.";
        if (!ScheduleOffPanel.Letterings.ContainsKey(form.Lettering ?? "")) return "Pick a lettering.";
        if (!ScheduleOffPanel.Layouts.ContainsKey(form.Layout ?? "")) return "Pick a layout.";
        var spriteIds = form.SpriteIds.OfType<int>().Distinct().ToList();
        if (await db.ScheduleImages.CountAsync(i => spriteIds.Contains(i.Id)) != spriteIds.Count)
            return "One of the sprites no longer exists. Pick again.";

        panel.Phrase = phrase;
        panel.Lettering = form.Lettering!;
        panel.Layout = form.Layout!;
        panel.Sprite1Id = form.Sprite1Id;
        panel.Sprite2Id = form.Sprite2Id;
        panel.Sprite3Id = form.Sprite3Id;
        (panel.Sprite1Rotate, panel.Sprite1FlipX, panel.Sprite1FlipY, panel.Sprite1Size) = (ImageTransform.Clamp(form.Sprite1Rotate), form.Sprite1FlipX, form.Sprite1FlipY, ImageTransform.ClampSize(form.Sprite1Size));
        (panel.Sprite2Rotate, panel.Sprite2FlipX, panel.Sprite2FlipY, panel.Sprite2Size) = (ImageTransform.Clamp(form.Sprite2Rotate), form.Sprite2FlipX, form.Sprite2FlipY, ImageTransform.ClampSize(form.Sprite2Size));
        (panel.Sprite3Rotate, panel.Sprite3FlipX, panel.Sprite3FlipY, panel.Sprite3Size) = (ImageTransform.Clamp(form.Sprite3Rotate), form.Sprite3FlipX, form.Sprite3FlipY, ImageTransform.ClampSize(form.Sprite3Size));
        return null;
    }

    private async Task<IActionResult> EditView(ScheduleOffPanel panel, bool isNew, string? error = null)
    {
        ViewData["Error"] = error;
        var images = await db.ScheduleImages.OrderBy(i => i.Name).Select(i => new ImageChoice(i.Id, i.Name)).ToListAsync();
        return View("Edit", new EditModel(panel, images, isNew));
    }
}
