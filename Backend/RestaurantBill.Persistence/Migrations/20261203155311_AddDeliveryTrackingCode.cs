using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace RestaurantBill.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddDeliveryTrackingCode : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "TrackingCode",
                table: "DeliveryOrders",
                type: "character varying(8)",
                maxLength: 8,
                nullable: false,
                defaultValue: "");

            // Var olan siparişlere uygulamadaki alfabeyle (0/O, 1/I/L yok) rastgele 8 karakterlik kod verilir. Benzersiz
            // indeksten önce çakışan kodlar yeniden üretilir; döngü çakışma kalmayınca biter. Rastgele değer satır
            // başına üretilsin diye alt sorgu satıra bağlıdır (d."Id").
            migrationBuilder.Sql("""
                DO $$
                DECLARE alphabet text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
                BEGIN
                    LOOP
                        UPDATE "DeliveryOrders" d
                        SET "TrackingCode" = (
                            SELECT string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
                            FROM generate_series(1, 8)
                            WHERE d."Id" IS NOT NULL)
                        WHERE d."TrackingCode" = ''
                           OR d."Id" IN (
                               SELECT x."Id" FROM (
                                   SELECT "Id", row_number() OVER (PARTITION BY "TrackingCode" ORDER BY "Id") AS rn
                                   FROM "DeliveryOrders") x
                               WHERE x.rn > 1);
                        EXIT WHEN NOT FOUND;
                    END LOOP;
                END $$;
                """);

            // Varsayılan '' yalnızca sütunu eklemek içindi; yeni siparişin kodunu uygulama üretir.
            migrationBuilder.Sql("""ALTER TABLE "DeliveryOrders" ALTER COLUMN "TrackingCode" DROP DEFAULT;""");

            migrationBuilder.CreateIndex(
                name: "IX_DeliveryOrders_TrackingCode",
                table: "DeliveryOrders",
                column: "TrackingCode",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_DeliveryOrders_TrackingCode",
                table: "DeliveryOrders");

            migrationBuilder.DropColumn(
                name: "TrackingCode",
                table: "DeliveryOrders");
        }
    }
}
