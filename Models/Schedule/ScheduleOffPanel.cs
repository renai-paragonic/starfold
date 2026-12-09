namespace starfold_mobile.Models.Schedule;

// A reusable off-day panel (e.g. "Sheep management"): a phrase in one of the
// lettering presets, laid out with up to three sprites from the image library.
public class ScheduleOffPanel
{
    public int Id { get; set; }
    public string Phrase { get; set; } = "";
    public string Lettering { get; set; } = "hand"; // condensed | chunky | wide | slab | hand
    public string Layout { get; set; } = "art-sides"; // art-sides | art-left | art-right | text-over
    public int? Sprite1Id { get; set; }
    public int? Sprite2Id { get; set; }
    public int? Sprite3Id { get; set; }
}
