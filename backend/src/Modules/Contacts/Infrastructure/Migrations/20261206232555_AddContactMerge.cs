using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Nihasdesk.Infrastructure.Persistence;

#nullable disable

namespace Nihasdesk.Modules.Contacts.Infrastructure.Migrations
{
    /// <inheritdoc />
    // Internal: only the module entry point may be public (architecture tests).
    // Additive only (ADR 0035): two nullable columns filled right away, their indexes, and one new table
    // with row-level security. Nothing is changed or dropped.
    internal partial class AddContactMerge : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "email_key",
                schema: "contacts",
                table: "contacts",
                type: "character varying(254)",
                maxLength: 254,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "phone_key",
                schema: "contacts",
                table: "contacts",
                type: "character varying(9)",
                maxLength: 9,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "duplicate_dismissals",
                schema: "contacts",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    first_contact_id = table.Column<Guid>(type: "uuid", nullable: false),
                    second_contact_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_duplicate_dismissals", x => x.id);
                    table.ForeignKey(
                        name: "fk_duplicate_dismissals_contacts_first_contact_id",
                        column: x => x.first_contact_id,
                        principalSchema: "contacts",
                        principalTable: "contacts",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_duplicate_dismissals_contacts_second_contact_id",
                        column: x => x.second_contact_id,
                        principalSchema: "contacts",
                        principalTable: "contacts",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_contacts_tenant_id_email_key",
                schema: "contacts",
                table: "contacts",
                columns: new[] { "tenant_id", "email_key" },
                filter: "email_key IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_contacts_tenant_id_phone_key",
                schema: "contacts",
                table: "contacts",
                columns: new[] { "tenant_id", "phone_key" },
                filter: "phone_key IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_duplicate_dismissals_first_contact_id",
                schema: "contacts",
                table: "duplicate_dismissals",
                column: "first_contact_id");

            migrationBuilder.CreateIndex(
                name: "ix_duplicate_dismissals_second_contact_id",
                schema: "contacts",
                table: "duplicate_dismissals",
                column: "second_contact_id");

            migrationBuilder.CreateIndex(
                name: "ix_duplicate_dismissals_tenant_id_first_contact_id_second_cont",
                schema: "contacts",
                table: "duplicate_dismissals",
                columns: new[] { "tenant_id", "first_contact_id", "second_contact_id" },
                unique: true);

            migrationBuilder.EnableTenantRowLevelSecurity("contacts", "duplicate_dismissals");

            // The same keys Contact.SetKeys computes: the email without case, and the phone's last 9 digits
            // when it has at least 9 (\D = anything that isn't a digit).
            migrationBuilder.Sql("""
                UPDATE contacts.contacts
                SET email_key = lower(email),
                    phone_key = CASE WHEN length(regexp_replace(phone, '\D', '', 'g')) >= 9
                                     THEN right(regexp_replace(phone, '\D', '', 'g'), 9) END
                WHERE email IS NOT NULL OR phone IS NOT NULL;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "duplicate_dismissals",
                schema: "contacts");

            migrationBuilder.DropIndex(
                name: "ix_contacts_tenant_id_email_key",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropIndex(
                name: "ix_contacts_tenant_id_phone_key",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "email_key",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "phone_key",
                schema: "contacts",
                table: "contacts");
        }
    }
}
