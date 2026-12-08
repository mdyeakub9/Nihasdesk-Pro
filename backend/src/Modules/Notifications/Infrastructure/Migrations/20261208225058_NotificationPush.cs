using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Nihasdesk.Infrastructure.Persistence;

#nullable disable

namespace Nihasdesk.Modules.Notifications.Infrastructure.Migrations
{
    /// <inheritdoc />
    // Internal: only the module entry point may be public (architecture tests). Additive only: new columns, tables and functions.
    internal partial class NotificationPush : Migration
    {
        private static readonly string[] TenantIdEndpointHash = ["tenant_id", "endpoint_hash"];
        private static readonly string[] TenantIdUserId = ["tenant_id", "user_id"];

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "last_daily_summary_on",
                schema: "notifications",
                table: "member_settings",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "show_names_outside",
                schema: "notifications",
                table: "member_settings",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.CreateTable(
                name: "browser_subscriptions",
                schema: "notifications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    endpoint_hash = table.Column<string>(type: "character(64)", fixedLength: true, maxLength: 64, nullable: false),
                    protected_data = table.Column<byte[]>(type: "bytea", nullable: false),
                    label = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: true),
                    last_success_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    failures = table.Column<int>(type: "integer", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_browser_subscriptions", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "email_outbox",
                schema: "notifications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    protected_message = table.Column<byte[]>(type: "bytea", nullable: false),
                    attempts = table.Column<int>(type: "integer", nullable: false),
                    next_attempt_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    failed_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    last_error = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_email_outbox", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "push_deliveries",
                schema: "notifications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    notification_id = table.Column<Guid>(type: "uuid", nullable: true),
                    protected_payload = table.Column<byte[]>(type: "bytea", nullable: false),
                    urgent = table.Column<bool>(type: "boolean", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_push_deliveries", x => x.id);
                });

            migrationBuilder.CreateIndex(
                name: "ix_browser_subscriptions_tenant_id_endpoint_hash",
                schema: "notifications",
                table: "browser_subscriptions",
                columns: TenantIdEndpointHash,
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_browser_subscriptions_tenant_id_user_id",
                schema: "notifications",
                table: "browser_subscriptions",
                columns: TenantIdUserId);

            migrationBuilder.CreateIndex(
                name: "ix_email_outbox_next_attempt_at",
                schema: "notifications",
                table: "email_outbox",
                column: "next_attempt_at",
                filter: "failed_at IS NULL");

            migrationBuilder.CreateIndex(
                name: "ix_push_deliveries_created_at",
                schema: "notifications",
                table: "push_deliveries",
                column: "created_at");

            // Browsers and queued pushes belong to a workspace (SEC-11). The email outbox has no tenant: like
            // Identity's, each row is one encrypted message the Workers host sends and deletes (ADR 0013).
            migrationBuilder.EnableTenantRowLevelSecurity("notifications", "browser_subscriptions");
            migrationBuilder.EnableTenantRowLevelSecurity("notifications", "push_deliveries");
            migrationBuilder.GrantAppRoleAccess("notifications");

            // The Workers push dispatcher finds queued pushes of all workspaces, which RLS hides (ADR 0036 §9): IDs only.
            migrationBuilder.Sql(
                """
                CREATE FUNCTION notifications.due_push(p_limit integer)
                RETURNS TABLE (tenant_id uuid, delivery_id uuid)
                LANGUAGE sql STABLE SECURITY DEFINER
                SET search_path = notifications, pg_temp
                AS $$
                    SELECT d.tenant_id, d.id FROM notifications.push_deliveries d
                    ORDER BY d.created_at
                    LIMIT LEAST(GREATEST(p_limit, 0), 100)
                $$;
                """);
            migrationBuilder.Sql("REVOKE ALL ON FUNCTION notifications.due_push(integer) FROM PUBLIC;");
            migrationBuilder.Sql($"GRANT EXECUTE ON FUNCTION notifications.due_push(integer) TO {RlsMigrationExtensions.AppRole};");

            // The daily summary job finds workspaces with recent or still open notifications: IDs only.
            migrationBuilder.Sql(
                """
                CREATE FUNCTION notifications.active_workspaces(p_since timestamptz)
                RETURNS SETOF uuid
                LANGUAGE sql STABLE SECURITY DEFINER
                SET search_path = notifications, pg_temp
                AS $$
                    SELECT DISTINCT n.tenant_id FROM notifications.notifications n
                    WHERE n.created_at >= p_since OR n.resolved_at >= p_since
                       OR (n.requires_action AND n.resolved_at IS NULL)
                $$;
                """);
            migrationBuilder.Sql("REVOKE ALL ON FUNCTION notifications.active_workspaces(timestamptz) FROM PUBLIC;");
            migrationBuilder.Sql($"GRANT EXECUTE ON FUNCTION notifications.active_workspaces(timestamptz) TO {RlsMigrationExtensions.AppRole};");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP FUNCTION notifications.active_workspaces(timestamptz);");
            migrationBuilder.Sql("DROP FUNCTION notifications.due_push(integer);");

            migrationBuilder.DropTable(
                name: "browser_subscriptions",
                schema: "notifications");

            migrationBuilder.DropTable(
                name: "email_outbox",
                schema: "notifications");

            migrationBuilder.DropTable(
                name: "push_deliveries",
                schema: "notifications");

            migrationBuilder.DropColumn(
                name: "last_daily_summary_on",
                schema: "notifications",
                table: "member_settings");

            migrationBuilder.DropColumn(
                name: "show_names_outside",
                schema: "notifications",
                table: "member_settings");
        }
    }
}
