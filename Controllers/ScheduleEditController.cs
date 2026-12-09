using System.Globalization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using starfold_mobile.Data;
using starfold_mobile.Models.Schedule;

namespace starfold_mobile.Controllers;

// The week editor: this week and the weeks ahead, one fold-out per day. A day
// saves either for its date only (an exception) or for every such weekday
// (the template). Signed in only.
[Route("schedule/edit"), Authorize]
public class ScheduleEditController(EzraDbContext db) : Controller
{
    public record ImageChoice(int Id, string Name);
    public record Day(DatedCard Placed, bool IsException, string? Error);
    public record WeekModel(DateOnly Sunday, DateOnly ThisWeek, List<Day> Days,
        List<ImageChoice> Images, List<ScheduleOffPanel> Panels, DateOnly? Open);

    // The posted form for one day. Length is in hours on the form.
    public record DayForm(CardKind Kind, TimeOnly? StartTime, decimal? LengthHours, string? Series, string? Topic,
        string? GuestName, string? GuestUrl, int? Icon1Id, int? Icon2Id, int? OffPanelId,
        int Icon1Rotate = 0, bool Icon1FlipX = false, bool Icon1FlipY = false,
        int Icon2Rotate = 0, bool Icon2FlipX = false, bool Icon2FlipY = false);

    [HttpGet("")]
    public async Task<IActionResult> Index(string? week, string? day)
    {
        var thisWeek = ThisWeek();
        var sunday = Parse(week) is { } w && ScheduleCalendar.WeekOf(w) >= thisWeek ? ScheduleCalendar.WeekOf(w) : thisWeek;
        return View(await Build(sunday, thisWeek, Parse(day)));
    }

    [HttpPost("{date}")]
    public async Task<IActionResult> Save(string date, string scope, DayForm form)
    {
        if (Editable(date) is not { } day) return NotFound();
        var card = new ScheduleException { Date = day };
        if (await Apply(form, card) is string error)
            return View("Index", await Build(ScheduleCalendar.WeekOf(day), ThisWeek(), day, (day, card, error)));

        var weekday = (int)day.DayOfWeek;
        var existing = await db.ScheduleExceptions.FindAsync(day);
        string message;
        if (scope == "every")
        {
            var template = await db.ScheduleDays.FindAsync(weekday);
            if (template is null) db.ScheduleDays.Add(template = new ScheduleDay { Weekday = weekday });
            Copy(card, template);
            // This date's own exception would hide what was just saved.
            if (existing is not null) db.ScheduleExceptions.Remove(existing);
            message = $"Saved for every {day.DayOfWeek}.";
        }
        else
        {
            if (existing is null) db.ScheduleExceptions.Add(card);
            else Copy(card, existing);
            message = $"Saved for {Label(day)} only.";
        }
        await db.SaveChangesAsync();
        TempData["Message"] = message;
        return Back(day);
    }

    [HttpPost("{date}/reset")]
    public async Task<IActionResult> Reset(string date)
    {
        if (Editable(date) is not { } day) return NotFound();
        if (await db.ScheduleExceptions.FindAsync(day) is { } existing)
        {
            db.ScheduleExceptions.Remove(existing);
            await db.SaveChangesAsync();
        }
        TempData["Message"] = $"{Label(day)} is back to the usual {day.DayOfWeek}.";
        return Back(day);
    }

    private static DateOnly ThisWeek() => ScheduleCalendar.WeekOf(ScheduleCalendar.Today(DateTime.UtcNow));

    // A Monday to Saturday in this week or later.
    private static DateOnly? Editable(string date) =>
        Parse(date) is { } d && d.DayOfWeek != DayOfWeek.Sunday && ScheduleCalendar.WeekOf(d) >= ThisWeek() ? d : null;

    private static DateOnly? Parse(string? s) =>
        DateOnly.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;

    public static string Slug(DateOnly d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    public static string Label(DateOnly d) => d.ToString("ddd M/d", CultureInfo.InvariantCulture);

    private RedirectResult Back(DateOnly day) =>
        Redirect($"/schedule/edit?week={Slug(ScheduleCalendar.WeekOf(day))}&day={Slug(day)}#day-{Slug(day)}");

    // Checks the form and copies it onto the card, or returns what's wrong.
    private async Task<string?> Apply(DayForm f, ScheduleCard card)
    {
        string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
        var series = Clean(f.Series);
        var topic = Clean(f.Topic);
        var guest = Clean(f.GuestName);
        var url = Clean(f.GuestUrl);
        card.Kind = f.Kind;
        card.StartTime = f.StartTime;
        card.LengthMinutes = f.LengthHours is { } h ? (int)Math.Round(h * 60) : 180;
        (card.Series, card.Topic, card.GuestName, card.GuestUrl) = (series, topic, guest, url);
        (card.Icon1Id, card.Icon2Id, card.OffPanelId) = (f.Icon1Id, f.Icon2Id, f.OffPanelId);
        (card.Icon1Rotate, card.Icon1FlipX, card.Icon1FlipY) = (ImageTransform.Clamp(f.Icon1Rotate), f.Icon1FlipX, f.Icon1FlipY);
        (card.Icon2Rotate, card.Icon2FlipX, card.Icon2FlipY) = (ImageTransform.Clamp(f.Icon2Rotate), f.Icon2FlipX, f.Icon2FlipY);
        // The form posts both kinds' fields; keep only the chosen kind's.
        if (f.Kind == CardKind.Off)
        {
            (card.StartTime, card.LengthMinutes, card.Series, card.Topic, card.GuestName, card.GuestUrl, card.Icon1Id, card.Icon2Id)
                = (null, 180, null, null, null, null, null, null);
            (card.Icon1Rotate, card.Icon1FlipX, card.Icon1FlipY, card.Icon2Rotate, card.Icon2FlipX, card.Icon2FlipY)
                = (0, false, false, 0, false, false);
        }
        else card.OffPanelId = null;

        if (!Enum.IsDefined(f.Kind)) return "Pick stream or off.";
        if (f.Kind == CardKind.Stream)
        {
            if (f.StartTime is null) return "A stream needs a start time.";
            if (card.LengthMinutes is < 30 or > 720) return "The length must be between half an hour and 12 hours.";
        }
        if (series?.Length > 80 || topic?.Length > 120 || guest?.Length > 60) return "Keep the series to 80 characters, the topic to 120 and the guest to 60.";
        if (url is not null && !(Uri.TryCreate(url, UriKind.Absolute, out var u) && u.Scheme is "https" or "http" && url.Length <= 300))
            return "The guest link must be a full web address, like https://twitch.tv/name.";
        int[] icons = [.. new[] { f.Icon1Id, f.Icon2Id }.OfType<int>().Distinct()];
        if (await db.ScheduleImages.CountAsync(i => icons.Contains(i.Id)) != icons.Length)
            return "One of the icons no longer exists. Pick again.";
        if (f.OffPanelId is int p && !await db.ScheduleOffPanels.AnyAsync(x => x.Id == p))
            return "That panel no longer exists. Pick again.";
        return null;
    }

    private static void Copy(ScheduleCard from, ScheduleCard to)
    {
        to.Kind = from.Kind;
        to.StartTime = from.StartTime;
        to.LengthMinutes = from.LengthMinutes;
        (to.Series, to.Topic, to.GuestName, to.GuestUrl) = (from.Series, from.Topic, from.GuestName, from.GuestUrl);
        (to.Icon1Id, to.Icon2Id, to.OffPanelId) = (from.Icon1Id, from.Icon2Id, from.OffPanelId);
        (to.Icon1Rotate, to.Icon1FlipX, to.Icon1FlipY) = (from.Icon1Rotate, from.Icon1FlipX, from.Icon1FlipY);
        (to.Icon2Rotate, to.Icon2FlipX, to.Icon2FlipY) = (from.Icon2Rotate, from.Icon2FlipX, from.Icon2FlipY);
    }

    // The week's six days. A day with a failed save shows the posted values
    // and the error instead of what's stored.
    private async Task<WeekModel> Build(DateOnly sunday, DateOnly thisWeek, DateOnly? open,
        (DateOnly Date, ScheduleCard Card, string Error)? failed = null)
    {
        var template = await db.ScheduleDays.AsNoTracking().ToListAsync();
        var exceptions = await db.ScheduleExceptions.AsNoTracking()
            .Where(e => e.Date > sunday && e.Date < sunday.AddDays(7)).ToListAsync();
        var exceptionDates = exceptions.Select(e => e.Date).ToHashSet();
        var days = ScheduleCalendar.Week(sunday, template, exceptions).Select(placed =>
            failed is { } x && x.Date == placed.Date
                ? new Day(ScheduleCalendar.Place(x.Date, x.Card), exceptionDates.Contains(x.Date), x.Error)
                : new Day(placed, exceptionDates.Contains(placed.Date), null)).ToList();
        var images = await db.ScheduleImages.OrderBy(i => i.Name).Select(i => new ImageChoice(i.Id, i.Name)).ToListAsync();
        var panels = await db.ScheduleOffPanels.AsNoTracking().OrderBy(p => p.Phrase).ToListAsync();
        return new WeekModel(sunday, thisWeek, days, images, panels, open);
    }
}
