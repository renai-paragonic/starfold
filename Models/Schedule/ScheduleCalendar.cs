namespace starfold_mobile.Models.Schedule;

// A card placed on a date. StartUtc and EndUtc are set for stream cards with
// a start time. Card is null when the template has no card for that weekday.
public record DatedCard(DateOnly Date, ScheduleCard? Card, DateTime? StartUtc, DateTime? EndUtc)
{
    public bool IsLive(DateTime nowUtc) => StartUtc <= nowUtc && nowUtc < EndUtc;
}

// The one place the schedule's rules live: the page, the homepage teaser and
// /schedule/next.json (which Paraclete's !schedule reads) all use it.
// A week is "the week of" its Sunday and shows Monday to Saturday. Times are
// Central. US clocks change at 2am on a Sunday, and Sundays are never
// scheduled, so a start time never falls in a skipped or repeated hour.
public static class ScheduleCalendar
{
    public static readonly TimeZoneInfo Zone = TimeZoneInfo.FindSystemTimeZoneById("America/Chicago");

    public static DateOnly Today(DateTime nowUtc) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(nowUtc, DateTimeKind.Utc), Zone));

    public static DateOnly WeekOf(DateOnly date) => date.AddDays(-(int)date.DayOfWeek);

    public static List<DatedCard> Week(DateOnly sunday,
        IEnumerable<ScheduleDay> template, IEnumerable<ScheduleException> exceptions)
    {
        var byWeekday = template.ToDictionary(d => d.Weekday);
        var byDate = exceptions.ToDictionary(e => e.Date);
        return Enumerable.Range(1, 6).Select(i =>
        {
            var date = sunday.AddDays(i);
            ScheduleCard? card = byDate.TryGetValue(date, out var ex) ? ex : byWeekday.GetValueOrDefault(i);
            return Place(date, card);
        }).ToList();
    }

    // The stream that's live now, or else the next one to start, looking
    // two weeks ahead. Null if nothing is scheduled in that time.
    public static DatedCard? Next(DateTime nowUtc,
        IEnumerable<ScheduleDay> template, IEnumerable<ScheduleException> exceptions)
    {
        var templateList = template.ToList();
        var exceptionList = exceptions.ToList();
        var thisWeek = WeekOf(Today(nowUtc));
        // Last week too, so a stream that ran past midnight into Sunday still counts as live.
        return Enumerable.Range(-1, 3)
            .SelectMany(w => Week(thisWeek.AddDays(7 * w), templateList, exceptionList))
            .Where(c => c.StartUtc is not null && nowUtc < c.EndUtc)
            .MinBy(c => c.StartUtc);
    }

    // A card on a date, with its UTC start and end if it's a timed stream.
    public static DatedCard Place(DateOnly date, ScheduleCard? card)
    {
        if (card is not { Kind: CardKind.Stream, StartTime: { } start })
            return new DatedCard(date, card, null, null);
        var startUtc = TimeZoneInfo.ConvertTimeToUtc(date.ToDateTime(start), Zone);
        return new DatedCard(date, card, startUtc, startUtc.AddMinutes(card.LengthMinutes));
    }
}
