using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RestaurantBill.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddFinanceRecurring : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "RecurringId",
                table: "FinanceEntries",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "FinanceRecurrings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    BranchId = table.Column<Guid>(type: "uuid", nullable: false),
                    Type = table.Column<int>(type: "integer", nullable: false),
                    CategoryId = table.Column<Guid>(type: "uuid", nullable: false),
                    Amount = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    IsFixedAmount = table.Column<bool>(type: "boolean", nullable: false),
                    PaymentMethod = table.Column<int>(type: "integer", nullable: false),
                    Description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    Frequency = table.Column<int>(type: "integer", nullable: false),
                    WeekDay = table.Column<int>(type: "integer", nullable: true),
                    MonthDay = table.Column<int>(type: "integer", nullable: true),
                    Month = table.Column<int>(type: "integer", nullable: true),
                    StartDate = table.Column<DateOnly>(type: "date", nullable: false),
                    EndDate = table.Column<DateOnly>(type: "date", nullable: true),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    GeneratedThrough = table.Column<DateOnly>(type: "date", nullable: true),
                    CreatedUser = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FinanceRecurrings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FinanceRecurrings_Branches_BranchId",
                        column: x => x.BranchId,
                        principalTable: "Branches",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_FinanceRecurrings_FinanceCategories_CategoryId",
                        column: x => x.CategoryId,
                        principalTable: "FinanceCategories",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "FinanceRecurringOccurrences",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    RecurringId = table.Column<Guid>(type: "uuid", nullable: false),
                    BranchId = table.Column<Guid>(type: "uuid", nullable: false),
                    DueDate = table.Column<DateOnly>(type: "date", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    EstimatedAmount = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    FinanceEntryId = table.Column<Guid>(type: "uuid", nullable: true),
                    ResolvedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    CreatedUser = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    IsDeleted = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FinanceRecurringOccurrences", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FinanceRecurringOccurrences_Branches_BranchId",
                        column: x => x.BranchId,
                        principalTable: "Branches",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_FinanceRecurringOccurrences_FinanceEntries_FinanceEntryId",
                        column: x => x.FinanceEntryId,
                        principalTable: "FinanceEntries",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_FinanceRecurringOccurrences_FinanceRecurrings_RecurringId",
                        column: x => x.RecurringId,
                        principalTable: "FinanceRecurrings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_FinanceEntries_RecurringId",
                table: "FinanceEntries",
                column: "RecurringId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceRecurringOccurrences_BranchId_Status",
                table: "FinanceRecurringOccurrences",
                columns: new[] { "BranchId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_FinanceRecurringOccurrences_FinanceEntryId",
                table: "FinanceRecurringOccurrences",
                column: "FinanceEntryId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceRecurringOccurrences_RecurringId_DueDate",
                table: "FinanceRecurringOccurrences",
                columns: new[] { "RecurringId", "DueDate" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_FinanceRecurrings_BranchId",
                table: "FinanceRecurrings",
                column: "BranchId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceRecurrings_CategoryId",
                table: "FinanceRecurrings",
                column: "CategoryId");

            migrationBuilder.AddForeignKey(
                name: "FK_FinanceEntries_FinanceRecurrings_RecurringId",
                table: "FinanceEntries",
                column: "RecurringId",
                principalTable: "FinanceRecurrings",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_FinanceEntries_FinanceRecurrings_RecurringId",
                table: "FinanceEntries");

            migrationBuilder.DropTable(
                name: "FinanceRecurringOccurrences");

            migrationBuilder.DropTable(
                name: "FinanceRecurrings");

            migrationBuilder.DropIndex(
                name: "IX_FinanceEntries_RecurringId",
                table: "FinanceEntries");

            migrationBuilder.DropColumn(
                name: "RecurringId",
                table: "FinanceEntries");
        }
    }
}
