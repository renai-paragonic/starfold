using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace starfold_mobile.Data.Migrations
{
    /// <inheritdoc />
    public partial class ScheduleImageTransforms : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "sprite1_flip_x",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "sprite1_flip_y",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "sprite1_rotate",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "sprite2_flip_x",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "sprite2_flip_y",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "sprite2_rotate",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "sprite3_flip_x",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "sprite3_flip_y",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "sprite3_rotate",
                table: "schedule_off_panels",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "icon1_flip_x",
                table: "schedule_exceptions",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "icon1_flip_y",
                table: "schedule_exceptions",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "icon1_rotate",
                table: "schedule_exceptions",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "icon2_flip_x",
                table: "schedule_exceptions",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "icon2_flip_y",
                table: "schedule_exceptions",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "icon2_rotate",
                table: "schedule_exceptions",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "icon1_flip_x",
                table: "schedule_days",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "icon1_flip_y",
                table: "schedule_days",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "icon1_rotate",
                table: "schedule_days",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "icon2_flip_x",
                table: "schedule_days",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "icon2_flip_y",
                table: "schedule_days",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "icon2_rotate",
                table: "schedule_days",
                type: "INTEGER",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "sprite1_flip_x",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "sprite1_flip_y",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "sprite1_rotate",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "sprite2_flip_x",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "sprite2_flip_y",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "sprite2_rotate",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "sprite3_flip_x",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "sprite3_flip_y",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "sprite3_rotate",
                table: "schedule_off_panels");

            migrationBuilder.DropColumn(
                name: "icon1_flip_x",
                table: "schedule_exceptions");

            migrationBuilder.DropColumn(
                name: "icon1_flip_y",
                table: "schedule_exceptions");

            migrationBuilder.DropColumn(
                name: "icon1_rotate",
                table: "schedule_exceptions");

            migrationBuilder.DropColumn(
                name: "icon2_flip_x",
                table: "schedule_exceptions");

            migrationBuilder.DropColumn(
                name: "icon2_flip_y",
                table: "schedule_exceptions");

            migrationBuilder.DropColumn(
                name: "icon2_rotate",
                table: "schedule_exceptions");

            migrationBuilder.DropColumn(
                name: "icon1_flip_x",
                table: "schedule_days");

            migrationBuilder.DropColumn(
                name: "icon1_flip_y",
                table: "schedule_days");

            migrationBuilder.DropColumn(
                name: "icon1_rotate",
                table: "schedule_days");

            migrationBuilder.DropColumn(
                name: "icon2_flip_x",
                table: "schedule_days");

            migrationBuilder.DropColumn(
                name: "icon2_flip_y",
                table: "schedule_days");

            migrationBuilder.DropColumn(
                name: "icon2_rotate",
                table: "schedule_days");
        }
    }
}
