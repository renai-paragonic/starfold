using System.Text;
using starfold_mobile.Controllers;

namespace Starfold.Tests;

public class ScheduleImageTypeTests
{
    private static byte[] Bytes(params byte[] head) => [.. head, .. new byte[16]];

    [Fact]
    public void Recognises_the_four_formats_by_their_first_bytes()
    {
        Assert.Equal("image/png", ScheduleImagesController.ImageType(Bytes(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)));
        Assert.Equal("image/jpeg", ScheduleImagesController.ImageType(Bytes(0xFF, 0xD8, 0xFF, 0xE0)));
        Assert.Equal("image/gif", ScheduleImagesController.ImageType(Bytes([.. "GIF89a"u8])));
        Assert.Equal("image/gif", ScheduleImagesController.ImageType(Bytes([.. "GIF87a"u8])));
        Assert.Equal("image/webp", ScheduleImagesController.ImageType(Bytes([.. "RIFF"u8, 0, 0, 0, 0, .. "WEBP"u8])));
    }

    [Theory]
    [InlineData("<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>")]
    [InlineData("<html><body>not an image</body></html>")]
    [InlineData("RIFF....WAVEfmt ")] // a RIFF file that isn't WebP
    [InlineData("")]
    public void Rejects_anything_else(string content) =>
        Assert.Null(ScheduleImagesController.ImageType(Encoding.ASCII.GetBytes(content)));
}
