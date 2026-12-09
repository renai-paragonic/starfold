using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using starfold_mobile.Data;
using starfold_mobile.Models.Schedule;

namespace starfold_mobile.Controllers;

// The schedule's image library (sprites, stream icons, game logos, guest
// avatars): upload, list and delete, signed in only. Images are served to
// everyone from /schedule/img/{id}.
[Route("schedule/images"), Authorize]
public class ScheduleImagesController(EzraDbContext db) : Controller
{
    public const int MaxBytes = 2 * 1024 * 1024;
    public const int MaxNameLength = 60;

    public record Row(int Id, string Name, string ContentType, int Bytes);

    [HttpGet("")]
    public async Task<IActionResult> Index() => View(await Rows());

    private Task<List<Row>> Rows() =>
        db.ScheduleImages.OrderBy(i => i.Name)
            .Select(i => new Row(i.Id, i.Name, i.ContentType, i.Data.Length)).ToListAsync();

    // The request cap is looser than MaxBytes, so a too-big image gets the
    // friendly message below rather than a bare 413.
    [HttpPost(""), RequestSizeLimit(10 * 1024 * 1024)]
    public async Task<IActionResult> Upload(string? name, IFormFile? file)
    {
        name = name?.Trim() ?? "";
        string? error =
            name.Length == 0 ? "Give the image a name." :
            name.Length > MaxNameLength ? $"Keep the name to {MaxNameLength} characters." :
            file is null || file.Length == 0 ? "Choose an image to upload." :
            file.Length > MaxBytes ? "That image is over 2 MB." : null;
        byte[] data = [];
        string? type = null;
        if (error is null)
        {
            using var ms = new MemoryStream();
            await file!.CopyToAsync(ms);
            data = ms.ToArray();
            type = ImageType(data);
            if (type is null) error = "That isn't a PNG, JPG, GIF or WebP image.";
        }
        if (error is not null)
        {
            ViewData["Error"] = error;
            ViewData["Name"] = name;
            return View("Index", await Rows());
        }

        db.ScheduleImages.Add(new ScheduleImage { Name = name, ContentType = type!, Data = data, CreatedUtc = DateTime.UtcNow });
        await db.SaveChangesAsync();
        TempData["Message"] = $"Uploaded \"{name}\".";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost("{id:int}/delete")]
    public async Task<IActionResult> Delete(int id)
    {
        var image = await db.ScheduleImages.FindAsync(id);
        if (image is null) return NotFound();
        db.ScheduleImages.Remove(image);
        await db.SaveChangesAsync();
        TempData["Message"] = $"Deleted \"{image.Name}\".";
        return RedirectToAction(nameof(Index));
    }

    // An image never changes under its id (a new upload gets a new id), so
    // browsers may keep it for a year.
    [HttpGet("/schedule/img/{id:int}"), AllowAnonymous]
    public async Task<IActionResult> Image(int id)
    {
        var image = await db.ScheduleImages.AsNoTracking()
            .Where(i => i.Id == id).Select(i => new { i.ContentType, i.Data }).FirstOrDefaultAsync();
        if (image is null) return NotFound();
        Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(image.Data, image.ContentType);
    }

    // The type comes from the file's first bytes, not from the browser's
    // claim or the file name. Only these four formats are accepted (no SVG,
    // which can carry script).
    public static string? ImageType(ReadOnlySpan<byte> d) =>
        d.StartsWith((byte[])[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) ? "image/png" :
        d.StartsWith((byte[])[0xFF, 0xD8, 0xFF]) ? "image/jpeg" :
        d.StartsWith("GIF87a"u8) || d.StartsWith("GIF89a"u8) ? "image/gif" :
        d.Length >= 12 && d.StartsWith("RIFF"u8) && d[8..12].SequenceEqual("WEBP"u8) ? "image/webp" :
        null;
}
