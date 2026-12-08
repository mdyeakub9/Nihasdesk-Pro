using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Nihasdesk.Infrastructure.Persistence;

#nullable disable

namespace Nihasdesk.Modules.Notifications.Infrastructure.Migrations
{
    /// <inheritdoc />
    // Internal: only the module entry point may be public (architecture tests). New schema: additive only.
    internal partial class InitialNotifications : Migration
    {
        private static readonly string[] TenantIdUserId = ["tenant_id", "user_id"];
        private static readonly string[] TenantIdNotificationIdUserId = ["tenant_id", "notification_id", "user_id"];
        private static readonly string[] TenantIdContactId = ["tenant_id", "contact_id"];
        private static readonly string[] TenantIdCreatedAtId = ["tenant_id", "created_at", "id"];
        private static readonly string[] TenantIdSourceKey = ["tenant_id", "source_key"];

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "notifications");

            migrationBuilder.CreateTable(
                name: "member_settings",
                schema: "notifications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    read_all_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_member_settings", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "notifications",
                schema: "notifications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    type = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    source_key = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    requires_action = table.Column<bool>(type: "boolean", nullable: false),
                    recipient_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    conversation_id = table.Column<Guid>(type: "uuid", nullable: true),
                    contact_id = table.Column<Guid>(type: "uuid", nullable: true),
                    order_id = table.Column<Guid>(type: "uuid", nullable: true),
                    actor_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    channel = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    detail = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    resolved_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    resolved_by_user_id = table.Column<Guid>(type: "uuid", nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_notifications", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "notification_states",
                schema: "notifications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    notification_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    read_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    snoozed_until = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_notification_states", x => x.id);
                    table.ForeignKey(
                        name: "fk_notification_states_notifications_notification_id",
                        column: x => x.notification_id,
                        principalSchema: "notifications",
                        principalTable: "notifications",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_member_settings_tenant_id_user_id",
                schema: "notifications",
                table: "member_settings",
                columns: TenantIdUserId,
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_notification_states_notification_id",
                schema: "notifications",
                table: "notification_states",
                column: "notification_id");

            migrationBuilder.CreateIndex(
                name: "ix_notification_states_tenant_id_notification_id_user_id",
                schema: "notifications",
                table: "notification_states",
                columns: TenantIdNotificationIdUserId,
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_notification_states_tenant_id_user_id",
                schema: "notifications",
                table: "notification_states",
                columns: TenantIdUserId);

            migrationBuilder.CreateIndex(
                name: "ix_notifications_tenant_id_contact_id",
                schema: "notifications",
                table: "notifications",
                columns: TenantIdContactId);

            migrationBuilder.CreateIndex(
                name: "ix_notifications_tenant_id_created_at_id",
                schema: "notifications",
                table: "notifications",
                columns: TenantIdCreatedAtId);

            migrationBuilder.CreateIndex(
                name: "ux_notifications_open_source",
                schema: "notifications",
                table: "notifications",
                columns: TenantIdSourceKey,
                unique: true,
                filter: "requires_action AND resolved_at IS NULL");

            // SEC-11: tenant isolation in the database too (docs/standards/database.md).
            migrationBuilder.EnableTenantRowLevelSecurity("notifications", "notifications");
            migrationBuilder.EnableTenantRowLevelSecurity("notifications", "notification_states");
            migrationBuilder.EnableTenantRowLevelSecurity("notifications", "member_settings");
            migrationBuilder.GrantAppRoleAccess("notifications");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "member_settings",
                schema: "notifications");

            migrationBuilder.DropTable(
                name: "notification_states",
                schema: "notifications");

            migrationBuilder.DropTable(
                name: "notifications",
                schema: "notifications");
        }
    }
}
