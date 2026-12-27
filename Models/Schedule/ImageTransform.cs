using System.Globalization;

namespace starfold_mobile.Models.Schedule;

// An image slot's rotation (degrees, clockwise) and flips, as set in the
// editors. The flip applies first, then the rotation, so a flipped image
// still turns the way the slider says. Size (percent, panel sprites only)
// draws the image smaller with the CSS scale property, which keeps its
// layout box, so nothing around it moves.
public record ImageTransform(int Rotate, bool FlipX, bool FlipY, int Size = 100)
{
    public const int MaxDegrees = 180;
    public const int MinSize = 20;
    public const int MaxSize = 100;

    public static int Clamp(int degrees) => Math.Clamp(degrees, -MaxDegrees, MaxDegrees);
    public static int ClampSize(int percent) => Math.Clamp(percent, MinSize, MaxSize);

    // The CSS transform, or null when the image is left as is.
    public string? Css()
    {
        var parts = new List<string>();
        if (Rotate != 0) parts.Add(string.Create(CultureInfo.InvariantCulture, $"rotate({Rotate}deg)"));
        if (FlipX || FlipY) parts.Add($"scale({(FlipX ? -1 : 1)}, {(FlipY ? -1 : 1)})");
        return parts.Count == 0 ? null : string.Join(' ', parts);
    }

    // For an img's style attribute (null leaves the attribute out).
    public string? Style()
    {
        var parts = new List<string>();
        if (Css() is { } css) parts.Add($"transform: {css}");
        if (Size < MaxSize) parts.Add($"scale: {Size}%");
        return parts.Count == 0 ? null : string.Join("; ", parts);
    }
}

// The editor fields for one slot: names start with Prefix (e.g. "Sprite1"),
// and the live preview applies them to the image matching Target. Sizable
// adds the Size slider.
public record ImageTransformFields(string Prefix, string Target, ImageTransform Value, bool Sizable = false);
