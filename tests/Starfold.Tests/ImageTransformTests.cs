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

    [Theory]
    [InlineData(0, false, 45, "scale: 45%")]
    [InlineData(30, true, 20, "transform: rotate(30deg) scale(-1, 1); scale: 20%")]
    [InlineData(30, false, 100, "transform: rotate(30deg)")]
    public void A_smaller_size_adds_the_scale_property(int rotate, bool flipX, int size, string style) =>
        Assert.Equal(style, new ImageTransform(rotate, flipX, false, size).Style());

    [Theory]
    [InlineData(0, 20)]
    [InlineData(150, 100)]
    [InlineData(55, 55)]
    public void Clamps_the_size_to_twenty_to_a_hundred_percent(int input, int expected) =>
        Assert.Equal(expected, ImageTransform.ClampSize(input));
}
