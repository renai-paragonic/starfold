namespace starfold_mobile.Models.Schedule;

// A reusable off-day panel (e.g. "Sheep management"): a phrase in one of the
// lettering presets, laid out with up to three sprites from the image library.
public class ScheduleOffPanel
{
    public const int MaxPhraseLength = 80;

    // CSS classes lettering-<key> and panel-<key> in schedule.css.
    public static readonly Dictionary<string, string> Letterings = new()
    {
        ["hand"] = "Handwritten", ["chunky"] = "Chunky caps", ["condensed"] = "Bold condensed",
        ["slab"] = "Slab italic", ["wide"] = "Wide",
    };
    public static readonly Dictionary<string, string> Layouts = new()
    {
        ["art-sides"] = "Art on both sides", ["art-left"] = "Art left, words right",
        ["art-right"] = "Words left, art right", ["text-over"] = "Words over art",
    };

    public int Id { get; set; }
    public string Phrase { get; set; } = "";
    public string Lettering { get; set; } = "hand";
    public string Layout { get; set; } = "art-sides";
    public int? Sprite1Id { get; set; }
    public int? Sprite2Id { get; set; }
    public int? Sprite3Id { get; set; }

    public int?[] SpriteIds => [Sprite1Id, Sprite2Id, Sprite3Id];
}
