using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Nihasdesk.Infrastructure.Persistence;

#nullable disable

namespace Nihasdesk.Modules.Contacts.Infrastructure.Migrations
{
    /// <inheritdoc />
    // Internal: only the module entry point may be public (architecture tests).
    // Additive only (ADR 0037): one new table with row-level security, one nullable column with a foreign
    // key (ON DELETE SET NULL) and two indexes. Nothing is changed or dropped.
    internal partial class AddCustomLeadStatuses : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "custom_status_id",
                schema: "contacts",
                table: "contacts",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "custom_lead_statuses",
                schema: "contacts",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    name = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    name_key = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    status_group = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    color = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_custom_lead_statuses", x => x.id);
                });

            migrationBuilder.CreateIndex(
                name: "ix_contacts_custom_status_id",
                schema: "contacts",
                table: "contacts",
                column: "custom_status_id",
                filter: "custom_status_id IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_custom_lead_statuses_tenant_id_name_key",
                schema: "contacts",
                table: "custom_lead_statuses",
                columns: new[] { "tenant_id", "name_key" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "fk_contacts_custom_statuses_custom_status_id",
                schema: "contacts",
                table: "contacts",
                column: "custom_status_id",
                principalSchema: "contacts",
                principalTable: "custom_lead_statuses",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.EnableTenantRowLevelSecurity("contacts", "custom_lead_statuses");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_contacts_custom_statuses_custom_status_id",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropTable(
                name: "custom_lead_statuses",
                schema: "contacts");

            migrationBuilder.DropIndex(
                name: "ix_contacts_custom_status_id",
                schema: "contacts",
                table: "contacts");

            migrationBuilder.DropColumn(
                name: "custom_status_id",
                schema: "contacts",
                table: "contacts");
        }
    }
}
