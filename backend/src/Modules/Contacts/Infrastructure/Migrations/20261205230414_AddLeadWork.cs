using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Nihasdesk.Infrastructure.Persistence;

#nullable disable

namespace Nihasdesk.Modules.Contacts.Infrastructure.Migrations
{
    /// <inheritdoc />
    // Internal: only the module entry point may be public (architecture tests).
    // Additive only (Issue #157 PR 2): new nullable columns, one NOT NULL column that is filled right away,
    // two new tables with row-level security, and new indexes. Nothing is changed or dropped.
    internal partial class AddLeadWork : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "follow_up_at",
                schema: "contacts",
                table: "contacts",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "follow_up_note",
                schema: "contacts",
                table: "contacts",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "last_activity_at",
                schema: "contacts",
                table: "contacts",
                type: "timestamp with time zone",
                nullable: false,
                defaultValue: new DateTimeOffset(new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)));

            migrationBuilder.AddColumn<Guid>(
                name: "owner_id",
                schema: "contacts",
                table: "contacts",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "tags",
                schema: "contacts",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    name = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    name_key = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_tags", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "contact_tags",
                schema: "contacts",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    contact_id = table.Column<Guid>(type: "uuid", nullable: false),
                    tag_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_contact_tags", x => x.id);
                    table.ForeignKey(
                        name: "fk_contact_tags_contacts_contact_id",
                        column: x => x.contact_id,
                        principalSchema: "contacts",
                        principalTable: "contacts",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_contact_tags_tags_tag_id",
                        column: x => x.tag_id,
                        principalSchema: "contacts",
                        principalTable: "tags",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_contacts_tenant_id_follow_up_at",
                schema: "contacts",
                table: "contacts",
                columns: new[] { "tenant_id", "follow_up_at" },
                filter: "follow_up_at IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_contacts_tenant_id_last_activity_at_id",
                schema: "contacts",
                table: "contacts",
                columns: new[] { "tenant_id", "last_activity_at", "id" });

            migrationBuilder.CreateIndex(
                name: "ix_contacts_tenant_id_lead_status",
                schema: "contacts",
                table: "contacts",
                columns: new[] { "tenant_id", "lead_status" });

            migrationBuilder.CreateIndex(
                name: "ix_contacts_tenant_id_owner_id",
                schema: "contacts",
                table: "contacts",
                columns: new[] { "tenant_id", "owner_id" });

            migrationBuilder.CreateIndex(
                name: "ix_contact_tags_contact_id",
                schema: "contacts",
                table: "contact_tags",
                column: "contact_id");

            migrationBuilder.CreateIndex(
                name: "ix_contact_tags_tag_id",
                schema: "contacts",
                table: "contact_tags",
                column: "tag_id");

            migrationBuilder.CreateIndex(
                name: "ix_contact_tags_tenant_id_contact_id_tag_id",
                schema: "contacts",
                table: "contact_tags",
                columns: new[] { "tenant_id", "contact_id", "tag_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_tags_tenant_id_name_key",
                schema: "contacts",
                table: "tags",
                columns: new[] { "tenant_id", "name_key" },
                unique: true);

            migrationBuilder.EnableTenantRowLevelSecurity("contacts", "tags");
            migrationBuilder.EnableTenantRowLevelSecurity("contacts", "contact_tags");

            // Last activity: the newest customer message of the contact's conversations, else when it was created.
            // Contacts migrates before Inbox; a new database has no inbox table yet and only needs created_at.
            migrationBuilder.Sql("""
                UPDATE contacts.contacts SET last_activity_at = created_at;

                DO $$
                BEGIN
                    IF to_regclass('inbox.conversations') IS NULL THEN
                        RETURN;
                    END IF;

                    UPDATE contacts.contacts AS c
                    SET last_activity_at = latest.at
                    FROM (
                        SELECT contact_id, tenant_id, max(last_inbound_at) AS at
                        FROM inbox.conversations
                        WHERE last_inbound_at IS NOT NULL
                        GROUP BY contact_id, tenant_id
                    ) AS latest
                    WHERE latest.contact_id = c.id AND latest.tenant_id = c.tenant_id AND latest.at > c.last_activity_at;
                END $$;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "contact_tags",
                schema: "contacts");

            migrationBuilder.DropTable(
                name: "tags",
                schema: "contacts");

            migrationBuilder.DropIndex(
                name: "ix_contacts_tenant_id_follow_up_at",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropIndex(
                name: "ix_contacts_tenant_id_last_activity_at_id",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropIndex(
                name: "ix_contacts_tenant_id_lead_status",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropIndex(
                name: "ix_contacts_tenant_id_owner_id",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "follow_up_at",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "follow_up_note",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "last_activity_at",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "owner_id",
                schema: "contacts",
                table: "contacts");
        }
    }
}
