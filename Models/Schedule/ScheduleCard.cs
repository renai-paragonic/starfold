using System.ComponentModel.DataAnnotations.Schema;

namespace starfold_mobile.Models.Schedule;

public enum CardKind { Stream, Off }

// One day's card on the schedule. The template week (ScheduleDay) and the
// one-date replacements (ScheduleException) share these fields.
public abstract class ScheduleCard
{
    public CardKind Kind { get; set; }

    // Stream cards. StartTime is Central time (America/Chicago).
    public TimeOnly? StartTime { get; set; }
    public int LengthMinutes { get; set; } = 180;
    public string? Series { get; set; }
    public string? Topic { get; set; }
    public string? GuestName { get; set; }
    public string? GuestUrl { get; set; }
    public int? Icon1Id { get; set; }
    public int? Icon2Id { get; set; }
    // Each icon's rotation and flips (see ImageTransform).
    public int Icon1Rotate { get; set; }
    public bool Icon1FlipX { get; set; }
    public bool Icon1FlipY { get; set; }
    public int Icon2Rotate { get; set; }
    public bool Icon2FlipX { get; set; }
    public bool Icon2FlipY { get; set; }

    [NotMapped] public ImageTransform Icon1Transform => new(Icon1Rotate, Icon1FlipX, Icon1FlipY);
    [NotMapped] public ImageTransform Icon2Transform => new(Icon2Rotate, Icon2FlipX, Icon2FlipY);

    // Off cards.
    public int? OffPanelId { get; set; }
}

// The template: the card for a weekday, every week. Weekday is 1 (Monday)
// to 6 (Saturday), as System.DayOfWeek numbers them; Sunday is never shown.
public class ScheduleDay : ScheduleCard
{
    public int Weekday { get; set; }
}

// Replaces the template's card on one date (a Monday to Saturday).
public class ScheduleException : ScheduleCard
{
    public DateOnly Date { get; set; }
}
