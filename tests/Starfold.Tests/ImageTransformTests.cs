using starfold_mobile.Models.Schedule;

namespace Starfold.Tests;

public class ImageTransformTests
{
    [Fact]
    public void An_untouched_image_has_no_style() =>
        Assert.Null(new ImageTransform(0, false, false).Style());

    [Theory]
    [InlineData(15, false, false, "rotate(15deg)")]
    [InlineData(-90, false, false, "rotate(-90deg)")]
    [InlineData(0, true, false, "scale(-1, 1)")]
    [InlineData(0, false, true, "scale(1, -1)")]
    [InlineData(0, true, true, "scale(-1, -1)")]
    // CSS applies the rightmost function first: flip, then rotate.
    [InlineData(45, true, false, "rotate(45deg) scale(-1, 1)")]
    public void Builds_the_css_transform(int rotate, bool flipX, bool flipY, string css)
    {
        var t = new ImageTransform(rotate, flipX, flipY);
        Assert.Equal(css, t.Css());
        Assert.Equal($"transform: {css}", t.Style());
    }

    [Theory]
    [InlineData(200, 180)]
    [InlineData(-181, -180)]
    [InlineData(37, 37)]
    public void Clamps_the_angle_to_a_half_turn_either_way(int input, int expected) =>
        Assert.Equal(expected, ImageTransform.Clamp(input));
}
