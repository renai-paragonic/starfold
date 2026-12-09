using starfold_mobile.Models.Schedule;

namespace Starfold.Tests;

public class ScheduleCalendarTests
{
    private static ScheduleDay Stream(int weekday, int hour, string series = "Gabbing & Good Book") => new()
    {
        Weekday = weekday, Kind = CardKind.Stream, StartTime = new TimeOnly(hour, 0), Series = series,
    };

    private static ScheduleDay Off(int weekday, int panel = 1) => new() { Weekday = weekday, Kind = CardKind.Off, OffPanelId = panel };

    // Tue/Thu 18:00 and Sat 08:00 streams; Mon/Wed/Fri off.
    private static readonly ScheduleDay[] Template =
        [Off(1), Stream(2, 18), Off(3), Stream(4, 18), Off(5), Stream(6, 8)];

    private static DateOnly D(int y, int m, int d) => new(y, m, d);
    private static DateTime Utc(int y, int m, int d, int h, int min = 0) => new(y, m, d, h, min, 0, DateTimeKind.Utc);

    [Theory]
    [InlineData(2026, 12, 8, 2026, 12, 6)]  // Tuesday
    [InlineData(2026, 12, 6, 2026, 12, 6)]  // Sunday starts its own week
    [InlineData(2026, 12, 12, 2026, 12, 6)] // Saturday
    [InlineData(2027, 1, 1, 2026, 12, 27)]  // across a year
    public void WeekOf_is_the_Sunday(int y, int m, int d, int sy, int sm, int sd) =>
        Assert.Equal(D(sy, sm, sd), ScheduleCalendar.WeekOf(D(y, m, d)));

    [Fact]
    public void Week_is_Monday_to_Saturday_from_the_template()
    {
        var week = ScheduleCalendar.Week(D(2026, 12, 6), Template, []);

        Assert.Equal([D(2026, 12, 7), D(2026, 12, 8), D(2026, 12, 9), D(2026, 12, 10), D(2026, 12, 11), D(2026, 12, 12)],
            week.Select(c => c.Date));
        Assert.Equal([CardKind.Off, CardKind.Stream, CardKind.Off, CardKind.Stream, CardKind.Off, CardKind.Stream],
            week.Select(c => c.Card!.Kind));
    }

    [Fact]
    public void Stream_times_are_Central_converted_to_UTC()
    {
        var week = ScheduleCalendar.Week(D(2026, 12, 6), Template, []);

        Assert.Equal(Utc(2026, 12, 9, 0), week[1].StartUtc);  // Tue 18:00 CST = 00:00Z Wed
        Assert.Equal(Utc(2026, 12, 9, 3), week[1].EndUtc);    // default length 3 hours
        Assert.Equal(Utc(2026, 12, 12, 14), week[5].StartUtc); // Sat 08:00 CST
        Assert.Null(week[0].StartUtc);                         // off day
    }

    [Theory]
    [InlineData(2026, 3, 1, 14)]   // week before DST starts (Sun 3/8): Sat 3/7 08:00 CST
    [InlineData(2026, 3, 8, 13)]   // DST week: Sat 3/14 08:00 CDT
    [InlineData(2026, 10, 25, 13)] // week before DST ends (Sun 11/1): Sat 10/31 CDT
    [InlineData(2026, 11, 1, 14)]  // DST over: Sat 11/7 CST
    public void Saturday_morning_follows_daylight_saving(int y, int m, int d, int utcHour)
    {
        var saturday = ScheduleCalendar.Week(D(y, m, d), Template, [])[5];

        Assert.Equal(Utc(y, m, d, utcHour).AddDays(6), saturday.StartUtc);
    }

    [Fact]
    public void Exceptions_replace_only_their_date()
    {
        ScheduleException[] exceptions =
        [
            new() { Date = D(2026, 12, 8), Kind = CardKind.Off, OffPanelId = 7 },                          // stream -> off
            new() { Date = D(2026, 12, 9), Kind = CardKind.Stream, StartTime = new TimeOnly(19, 30), LengthMinutes = 90 }, // off -> stream
            new() { Date = D(2026, 12, 10), Kind = CardKind.Stream, StartTime = new TimeOnly(18, 0), Topic = "Jonah Study" }, // new topic
            new() { Date = D(2026, 12, 15), Kind = CardKind.Off },                                         // next week
        ];

        var week = ScheduleCalendar.Week(D(2026, 12, 6), Template, exceptions);

        Assert.Equal(CardKind.Off, week[1].Card!.Kind);
        Assert.Equal(7, week[1].Card!.OffPanelId);
        Assert.Null(week[1].StartUtc);
        Assert.Equal(Utc(2026, 12, 10, 1, 30), week[2].StartUtc);
        Assert.Equal(Utc(2026, 12, 10, 3), week[2].EndUtc);
        Assert.Equal("Jonah Study", week[3].Card!.Topic);
        Assert.Same(Template[5], week[5].Card); // untouched days keep the template
    }

    [Fact]
    public void Missing_template_day_has_no_card()
    {
        var week = ScheduleCalendar.Week(D(2026, 12, 6), [Stream(2, 18)], []);

        Assert.Null(week[0].Card);
        Assert.NotNull(week[1].Card);
    }

    [Fact]
    public void Next_is_the_upcoming_stream()
    {
        // Mon 12/7 noon CST: next is Tue 18:00.
        var next = ScheduleCalendar.Next(Utc(2026, 12, 7, 18), Template, []);

        Assert.Equal(D(2026, 12, 8), next!.Date);
        Assert.False(next.IsLive(Utc(2026, 12, 7, 18)));
    }

    [Fact]
    public void Next_is_the_live_stream_until_it_ends()
    {
        var start = Utc(2026, 12, 9, 0); // Tue 18:00 CST

        Assert.True(ScheduleCalendar.Next(start, Template, [])!.IsLive(start));
        var nearEnd = start.AddMinutes(179);
        Assert.Equal(D(2026, 12, 8), ScheduleCalendar.Next(nearEnd, Template, [])!.Date);
        // At the end it's over, and Thursday is next.
        var end = start.AddHours(3);
        var next = ScheduleCalendar.Next(end, Template, [])!;
        Assert.Equal(D(2026, 12, 10), next.Date);
        Assert.False(next.IsLive(end));
    }

    [Fact]
    public void Next_rolls_into_next_week()
    {
        // Sat 12/12 after the morning stream, and Sunday: next is Tue 12/15.
        Assert.Equal(D(2026, 12, 15), ScheduleCalendar.Next(Utc(2026, 12, 12, 20), Template, [])!.Date);
        Assert.Equal(D(2026, 12, 15), ScheduleCalendar.Next(Utc(2026, 12, 13, 18), Template, [])!.Date);
    }

    [Fact]
    public void Next_skips_cancelled_streams()
    {
        ScheduleException[] exceptions = [new() { Date = D(2026, 12, 8), Kind = CardKind.Off }];

        Assert.Equal(D(2026, 12, 10), ScheduleCalendar.Next(Utc(2026, 12, 7, 18), Template, exceptions)!.Date);
    }

    [Fact]
    public void Late_Saturday_stream_is_still_live_on_Sunday()
    {
        // Sat 12/12 23:00 CST for 3 hours runs to 02:00 Sunday; check at 00:30 Sunday.
        ScheduleDay[] template = [new() { Weekday = 6, Kind = CardKind.Stream, StartTime = new TimeOnly(23, 0) }];
        var now = Utc(2026, 12, 13, 6, 30);

        var next = ScheduleCalendar.Next(now, template, [])!;

        Assert.Equal(D(2026, 12, 12), next.Date);
        Assert.True(next.IsLive(now));
    }

    [Fact]
    public void Next_is_null_with_nothing_scheduled()
    {
        Assert.Null(ScheduleCalendar.Next(Utc(2026, 12, 7, 18), [Off(1), Off(2)], []));
        // A stream card without a start time isn't schedulable either.
        Assert.Null(ScheduleCalendar.Next(Utc(2026, 12, 7, 18), [new ScheduleDay { Weekday = 2, Kind = CardKind.Stream }], []));
    }

    [Fact]
    public void Today_is_the_Central_date()
    {
        // 03:00Z on 12/9 is still 12/8 in Central.
        Assert.Equal(D(2026, 12, 8), ScheduleCalendar.Today(Utc(2026, 12, 9, 3)));
    }
}
