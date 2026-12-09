using System.Diagnostics;
using System.Globalization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using starfold_mobile.Data;
using starfold_mobile.Models;
using starfold_mobile.Models.Schedule;

namespace starfold_mobile.Controllers;

public class HomeController : Controller
{
    private readonly ILogger<HomeController> _logger;

    public HomeController(ILogger<HomeController> logger)
    {
        _logger = logger;
    }

    public IActionResult Index()
    {
        return View();
    }

    // The week shown: on a Sunday that's the week ahead, since a week is
    // "the week of" its Sunday and shows Monday to Saturday.
    public record SchedulePage(DateOnly Sunday, List<DatedCard> Days, DatedCard? Next, bool NextIsLive,
        Dictionary<int, ScheduleOffPanel> Panels);

    [HttpGet("schedule")]
    public async Task<IActionResult> Schedule([FromServices] EzraDbContext db)
    {
        var now = DateTime.UtcNow;
        var sunday = ScheduleCalendar.WeekOf(ScheduleCalendar.Today(now));
        var template = await db.ScheduleDays.AsNoTracking().ToListAsync();
        // Last week too, for Next: a Saturday stream can run past midnight.
        var exceptions = await db.ScheduleExceptions.AsNoTracking()
            .Where(e => e.Date > sunday.AddDays(-7) && e.Date < sunday.AddDays(14)).ToListAsync();
        var days = ScheduleCalendar.Week(sunday, template, exceptions);
        var next = ScheduleCalendar.Next(now, template, exceptions);
        var panelIds = days.Select(d => d.Card?.OffPanelId).OfType<int>().ToList();
        var panels = await db.ScheduleOffPanels.AsNoTracking().Where(p => panelIds.Contains(p.Id)).ToDictionaryAsync(p => p.Id);
        return View(new SchedulePage(sunday, days, next, next?.IsLive(now) == true, panels));
    }

    // The live or next stream, for Paraclete's !schedule. "stream" is null
    // when nothing is scheduled in the next two weeks.
    [HttpGet("schedule/next.json")]
    public async Task<IActionResult> NextStream([FromServices] EzraDbContext db)
    {
        var now = DateTime.UtcNow;
        var sunday = ScheduleCalendar.WeekOf(ScheduleCalendar.Today(now));
        var template = await db.ScheduleDays.AsNoTracking().ToListAsync();
        var exceptions = await db.ScheduleExceptions.AsNoTracking()
            .Where(e => e.Date > sunday.AddDays(-7) && e.Date < sunday.AddDays(14)).ToListAsync();
        var next = ScheduleCalendar.Next(now, template, exceptions);
        Response.Headers.CacheControl = "no-store";
        if (next is not { Card: { } card, StartUtc: { } start, EndUtc: { } end })
            return Json(new { stream = (object?)null });
        return Json(new
        {
            stream = new
            {
                live = next.IsLive(now),
                date = next.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                weekday = next.Date.DayOfWeek.ToString(),
                startCentral = card.StartTime!.Value.ToString("HH:mm", CultureInfo.InvariantCulture),
                startUtc = start,
                endUtc = end,
                series = card.Series,
                topic = card.Topic,
                guestName = card.GuestName,
                guestUrl = card.GuestUrl,
            },
        });
    }

    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
    }
}
