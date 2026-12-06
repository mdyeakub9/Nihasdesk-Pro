using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Nihasdesk.Modules.Contacts.Infrastructure.Migrations
{
    /// <inheritdoc />
    // Internal: only the module entry point may be public (architecture tests).
    // Additive only (Issue #168): two nullable columns, two NOT NULL columns with a default, new indexes and
    // a backfill of the new columns. Nothing is changed or dropped.
    internal partial class AddCustomerOrderStats : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "last_order_at",
                schema: "contacts",
                table: "contacts",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "orders_count",
                schema: "contacts",
                table: "contacts",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "spent_currency",
                schema: "contacts",
                table: "contacts",
                type: "character varying(3)",
                maxLength: 3,
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "total_spent",
                schema: "contacts",
                table: "contacts",
                type: "bigint",
                nullable: false,
                defaultValue: 0L);

            migrationBuilder.CreateIndex(
                name: "ix_contacts_tenant_id_last_order_at_id",
                schema: "contacts",
                table: "contacts",
                columns: new[] { "tenant_id", "last_order_at", "id" },
                filter: "last_order_at IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_contacts_tenant_id_orders_count_id",
                schema: "contacts",
                table: "contacts",
                columns: new[] { "tenant_id", "orders_count", "id" });

            migrationBuilder.CreateIndex(
                name: "ix_contacts_tenant_id_total_spent_id",
                schema: "contacts",
                table: "contacts",
                columns: new[] { "tenant_id", "total_spent", "id" });

            // Every contact gets the count, total and date of its confirmed orders so far. From now on Commerce
            // keeps them (ICustomerOrderStats). A new database has no orders table yet and nothing to move.
            migrationBuilder.Sql("""
                DO $$
                BEGIN
                    IF to_regclass('commerce.orders') IS NULL THEN
                        RETURN;
                    END IF;

                    UPDATE contacts.contacts AS c
                    SET orders_count = stats.orders_count,
                        total_spent = stats.total_spent,
                        spent_currency = stats.currency,
                        last_order_at = stats.last_order_at
                    FROM (
                        SELECT contact_id,
                               tenant_id,
                               count(*) AS orders_count,
                               sum(total) AS total_spent,
                               (array_agg(currency ORDER BY decided_at DESC NULLS LAST, number DESC))[1] AS currency,
                               max(decided_at) AS last_order_at
                        FROM commerce.orders
                        WHERE status = 'confirmed' AND contact_id IS NOT NULL
                        GROUP BY contact_id, tenant_id
                    ) AS stats
                    WHERE stats.contact_id = c.id AND stats.tenant_id = c.tenant_id;
                END $$;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_contacts_tenant_id_last_order_at_id",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropIndex(
                name: "ix_contacts_tenant_id_orders_count_id",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropIndex(
                name: "ix_contacts_tenant_id_total_spent_id",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "last_order_at",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "orders_count",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "spent_currency",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "total_spent",
                schema: "contacts",
                table: "contacts");
        }
    }
}
