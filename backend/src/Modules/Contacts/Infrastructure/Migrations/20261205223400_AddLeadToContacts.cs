using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Nihasdesk.Infrastructure.Persistence;

#nullable disable

namespace Nihasdesk.Modules.Contacts.Infrastructure.Migrations
{
    /// <inheritdoc />
    // Internal: only the module entry point may be public (architecture tests).
    // Additive only (ADR 0034 §5, expand step): new nullable columns, a default for the status, a new
    // table, and a backfill from the old per-conversation status. Nothing is changed or dropped;
    // inbox.conversations.lead_* stay until the contract step (Issue #157 PR 6).
    internal partial class AddLeadToContacts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "lead_reason",
                schema: "contacts",
                table: "contacts",
                type: "character varying(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "lead_reason_at",
                schema: "contacts",
                table: "contacts",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "lead_reason_order_id",
                schema: "contacts",
                table: "contacts",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "lead_reason_product_id",
                schema: "contacts",
                table: "contacts",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "lead_status",
                schema: "contacts",
                table: "contacts",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "new");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "lead_status_changed_at",
                schema: "contacts",
                table: "contacts",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "lost_reason",
                schema: "contacts",
                table: "contacts",
                type: "character varying(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "source_channel",
                schema: "contacts",
                table: "contacts",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "lead_events",
                schema: "contacts",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    contact_id = table.Column<Guid>(type: "uuid", nullable: false),
                    kind = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    from_value = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    to_value = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    reason = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: true),
                    product_id = table.Column<Guid>(type: "uuid", nullable: true),
                    order_id = table.Column<Guid>(type: "uuid", nullable: true),
                    user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_lead_events", x => x.id);
                    table.ForeignKey(
                        name: "fk_lead_events_contacts_contact_id",
                        column: x => x.contact_id,
                        principalSchema: "contacts",
                        principalTable: "contacts",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_lead_events_contact_id_at",
                schema: "contacts",
                table: "lead_events",
                columns: new[] { "contact_id", "at" });

            migrationBuilder.EnableTenantRowLevelSecurity("contacts", "lead_events");

            // Where each contact first wrote from: its oldest channel identity.
            migrationBuilder.Sql("""
                UPDATE contacts.contacts AS c
                SET source_channel = first.channel
                FROM (
                    SELECT DISTINCT ON (contact_id) contact_id, channel
                    FROM contacts.contact_identities
                    ORDER BY contact_id, created_at, id
                ) AS first
                WHERE first.contact_id = c.id AND c.source_channel IS NULL;
                """);

            // Each contact gets the strongest status of its conversations (customer > hot > spam > support > new),
            // with the reason of that conversation. Contacts migrates before Inbox, so the old columns exist on
            // every database that has data; a new database has nothing to move and skips this.
            migrationBuilder.Sql("""
                DO $$
                BEGIN
                    IF to_regclass('inbox.conversations') IS NULL THEN
                        RETURN;
                    END IF;

                    IF EXISTS (SELECT 1 FROM information_schema.columns
                               WHERE table_schema = 'inbox' AND table_name = 'conversations' AND column_name = 'lead_reason') THEN
                        UPDATE contacts.contacts AS c
                        SET lead_status = best.lead_status,
                            lead_reason = best.lead_reason,
                            lead_reason_product_id = best.lead_reason_product_id,
                            lead_reason_at = best.lead_reason_at,
                            lead_status_changed_at = best.lead_reason_at
                        FROM (
                            SELECT DISTINCT ON (contact_id) contact_id, tenant_id, lead_status, lead_reason, lead_reason_product_id, lead_reason_at
                            FROM inbox.conversations
                            WHERE lead_status IN ('customer', 'hot', 'spam', 'support')
                            ORDER BY contact_id,
                                     CASE lead_status WHEN 'customer' THEN 4 WHEN 'hot' THEN 3 WHEN 'spam' THEN 2 ELSE 1 END DESC,
                                     lead_reason_at DESC NULLS LAST,
                                     last_message_at DESC
                        ) AS best
                        WHERE best.contact_id = c.id AND best.tenant_id = c.tenant_id;
                    ELSE
                        UPDATE contacts.contacts AS c
                        SET lead_status = best.lead_status
                        FROM (
                            SELECT DISTINCT ON (contact_id) contact_id, tenant_id, lead_status
                            FROM inbox.conversations
                            WHERE lead_status IN ('customer', 'hot', 'spam', 'support')
                            ORDER BY contact_id,
                                     CASE lead_status WHEN 'customer' THEN 4 WHEN 'hot' THEN 3 WHEN 'spam' THEN 2 ELSE 1 END DESC,
                                     last_message_at DESC
                        ) AS best
                        WHERE best.contact_id = c.id AND best.tenant_id = c.tenant_id;
                    END IF;
                END $$;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "lead_events",
                schema: "contacts");

            migrationBuilder.DropColumn(
                name: "lead_reason",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "lead_reason_at",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "lead_reason_order_id",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "lead_reason_product_id",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "lead_status",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "lead_status_changed_at",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "lost_reason",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "source_channel",
                schema: "contacts",
                table: "contacts");
        }
    }
}
