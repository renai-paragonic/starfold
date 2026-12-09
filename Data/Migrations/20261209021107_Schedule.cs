using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace starfold_mobile.Data.Migrations
{
    /// <inheritdoc />
    public partial class Schedule : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "schedule_images",
                columns: table => new
                {
                    id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    name = table.Column<string>(type: "TEXT", nullable: false),
                    content_type = table.Column<string>(type: "TEXT", nullable: false),
                    data = table.Column<byte[]>(type: "BLOB", nullable: false),
                    created_utc = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_schedule_images", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "schedule_off_panels",
                columns: table => new
                {
                    id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    phrase = table.Column<string>(type: "TEXT", nullable: false),
                    lettering = table.Column<string>(type: "TEXT", nullable: false),
                    layout = table.Column<string>(type: "TEXT", nullable: false),
                    sprite1_id = table.Column<int>(type: "INTEGER", nullable: true),
                    sprite2_id = table.Column<int>(type: "INTEGER", nullable: true),
                    sprite3_id = table.Column<int>(type: "INTEGER", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_schedule_off_panels", x => x.id);
                    table.ForeignKey(
                        name: "FK_schedule_off_panels_schedule_images_sprite1_id",
                        column: x => x.sprite1_id,
                        principalTable: "schedule_images",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_schedule_off_panels_schedule_images_sprite2_id",
                        column: x => x.sprite2_id,
                        principalTable: "schedule_images",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_schedule_off_panels_schedule_images_sprite3_id",
                        column: x => x.sprite3_id,
                        principalTable: "schedule_images",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "schedule_days",
                columns: table => new
                {
                    weekday = table.Column<int>(type: "INTEGER", nullable: false),
                    kind = table.Column<string>(type: "TEXT", nullable: false),
                    start_time = table.Column<TimeOnly>(type: "TEXT", nullable: true),
                    length_minutes = table.Column<int>(type: "INTEGER", nullable: false),
                    series = table.Column<string>(type: "TEXT", nullable: true),
                    topic = table.Column<string>(type: "TEXT", nullable: true),
                    guest_name = table.Column<string>(type: "TEXT", nullable: true),
                    guest_url = table.Column<string>(type: "TEXT", nullable: true),
                    icon1_id = table.Column<int>(type: "INTEGER", nullable: true),
                    icon2_id = table.Column<int>(type: "INTEGER", nullable: true),
                    off_panel_id = table.Column<int>(type: "INTEGER", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_schedule_days", x => x.weekday);
                    table.ForeignKey(
                        name: "FK_schedule_days_schedule_images_icon1_id",
                        column: x => x.icon1_id,
                        principalTable: "schedule_images",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_schedule_days_schedule_images_icon2_id",
                        column: x => x.icon2_id,
                        principalTable: "schedule_images",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_schedule_days_schedule_off_panels_off_panel_id",
                        column: x => x.off_panel_id,
                        principalTable: "schedule_off_panels",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "schedule_exceptions",
                columns: table => new
                {
                    date = table.Column<DateOnly>(type: "TEXT", nullable: false),
                    kind = table.Column<string>(type: "TEXT", nullable: false),
                    start_time = table.Column<TimeOnly>(type: "TEXT", nullable: true),
                    length_minutes = table.Column<int>(type: "INTEGER", nullable: false),
                    series = table.Column<string>(type: "TEXT", nullable: true),
                    topic = table.Column<string>(type: "TEXT", nullable: true),
                    guest_name = table.Column<string>(type: "TEXT", nullable: true),
                    guest_url = table.Column<string>(type: "TEXT", nullable: true),
                    icon1_id = table.Column<int>(type: "INTEGER", nullable: true),
                    icon2_id = table.Column<int>(type: "INTEGER", nullable: true),
                    off_panel_id = table.Column<int>(type: "INTEGER", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_schedule_exceptions", x => x.date);
                    table.ForeignKey(
                        name: "FK_schedule_exceptions_schedule_images_icon1_id",
                        column: x => x.icon1_id,
                        principalTable: "schedule_images",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_schedule_exceptions_schedule_images_icon2_id",
                        column: x => x.icon2_id,
                        principalTable: "schedule_images",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_schedule_exceptions_schedule_off_panels_off_panel_id",
                        column: x => x.off_panel_id,
                        principalTable: "schedule_off_panels",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_schedule_days_icon1_id",
                table: "schedule_days",
                column: "icon1_id");

            migrationBuilder.CreateIndex(
                name: "IX_schedule_days_icon2_id",
                table: "schedule_days",
                column: "icon2_id");

            migrationBuilder.CreateIndex(
                name: "IX_schedule_days_off_panel_id",
                table: "schedule_days",
                column: "off_panel_id");

            migrationBuilder.CreateIndex(
                name: "IX_schedule_exceptions_icon1_id",
                table: "schedule_exceptions",
                column: "icon1_id");

            migrationBuilder.CreateIndex(
                name: "IX_schedule_exceptions_icon2_id",
                table: "schedule_exceptions",
                column: "icon2_id");

            migrationBuilder.CreateIndex(
                name: "IX_schedule_exceptions_off_panel_id",
                table: "schedule_exceptions",
                column: "off_panel_id");

            migrationBuilder.CreateIndex(
                name: "IX_schedule_off_panels_sprite1_id",
                table: "schedule_off_panels",
                column: "sprite1_id");

            migrationBuilder.CreateIndex(
                name: "IX_schedule_off_panels_sprite2_id",
                table: "schedule_off_panels",
                column: "sprite2_id");

            migrationBuilder.CreateIndex(
                name: "IX_schedule_off_panels_sprite3_id",
                table: "schedule_off_panels",
                column: "sprite3_id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "schedule_days");

            migrationBuilder.DropTable(
                name: "schedule_exceptions");

            migrationBuilder.DropTable(
                name: "schedule_off_panels");

            migrationBuilder.DropTable(
                name: "schedule_images");
        }
    }
}
