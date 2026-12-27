using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace starfold_mobile.Data.Migrations
{
    /// <inheritdoc />
    public partial class ScheduleSpriteSizes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "sprite1_size",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: 100); // existing panels keep full size

            migrationBuilder.AddColumn<int>(
                name: "sprite2_size",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: 100); // existing panels keep full size

            migrationBuilder.AddColumn<int>(
                name: "sprite3_size",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: 100); // existing panels keep full size
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "sprite1_size",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "sprite2_size",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "sprite3_size",
                table: "schedule_off_panels");
        }
    }
}
