namespace starfold_mobile.Models.Schedule;

// An uploaded picture (sprite, stream icon, game logo, guest avatar). Kept in
// the database rather than on disk so the daily backup covers it.
public class ScheduleImage
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string ContentType { get; set; } = "";
    public byte[] Data { get; set; } = [];
    public DateTime CreatedUtc { get; set; }
}
