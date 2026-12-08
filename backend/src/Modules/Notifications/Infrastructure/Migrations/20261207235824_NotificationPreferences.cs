using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Nihasdesk.Infrastructure.Persistence;

#nullable disable

namespace Nihasdesk.Modules.Notifications.Infrastructure.Migrations
{
    /// <inheritdoc />
    // Internal: only the module entry point may be public (architecture tests). Additive only: new columns, tables and functions.
    internal partial class NotificationPreferences : Migration
    {
        private static readonly string[] TenantIdUserIdType = ["tenant_id", "user_id", "type"];

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "escalated_at",
                schema: "notifications",
                table: "notifications",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<TimeOnly>(
                name: "daily_summary_at",
                schema: "notifications",
                table: "member_settings",
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "daily_summary_email",
                schema: "notifications",
                table: "member_settings",
                type: "boolean",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "do_not_disturb_until",
                schema: "notifications",
                table: "member_settings",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "missed_urgent_email",
                schema: "notifications",
                table: "member_settings",
                type: "boolean",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "quiet_days",
                schema: "notifications",
                table: "member_settings",
                type: "character varying(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "every");

            migrationBuilder.AddColumn<TimeOnly>(
                name: "quiet_from",
                schema: "notifications",
                table: "member_settings",
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "quiet_hours_on",
                schema: "notifications",
                table: "member_settings",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<TimeOnly>(
                name: "quiet_to",
                schema: "notifications",
                table: "member_settings",
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "time_zone",
                schema: "notifications",
                table: "member_settings",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "event_preferences",
                schema: "notifications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    type = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    in_app = table.Column<bool>(type: "boolean", nullable: false),
                    push = table.Column<bool>(type: "boolean", nullable: false),
                    email = table.Column<bool>(type: "boolean", nullable: false),
                    sound = table.Column<bool>(type: "boolean", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_event_preferences", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "workspace_settings",
                schema: "notifications",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    waiting_too_long_minutes = table.Column<int>(type: "integer", nullable: false),
                    escalate_to = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    tenant_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_workspace_settings", x => x.id);
                });

            migrationBuilder.CreateIndex(
                name: "ix_notifications_escalation_due",
                schema: "notifications",
                table: "notifications",
                column: "created_at",
                filter: "requires_action AND resolved_at IS NULL AND escalated_at IS NULL");

            migrationBuilder.CreateIndex(
                name: "ix_event_preferences_tenant_id_user_id_type",
                schema: "notifications",
                table: "event_preferences",
                columns: TenantIdUserIdType,
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_workspace_settings_tenant_id",
                schema: "notifications",
                table: "workspace_settings",
                column: "tenant_id",
                unique: true);

            migrationBuilder.EnableTenantRowLevelSecurity("notifications", "event_preferences");
            migrationBuilder.EnableTenantRowLevelSecurity("notifications", "workspace_settings");
            migrationBuilder.GrantAppRoleAccess("notifications");

            // The escalation job finds unread urgent work of all workspaces, which RLS hides from the app
            // (ADR 0036 §7): IDs only. Unread = no member read or snoozed it, and nobody's "mark all as read"
            // covers it. Workspaces that chose "nobody" are left out.
            migrationBuilder.Sql(
                """
                CREATE FUNCTION notifications.due_escalations(p_before timestamptz, p_after timestamptz, p_limit integer)
                RETURNS TABLE (tenant_id uuid, notification_id uuid)
                LANGUAGE sql STABLE SECURITY DEFINER
                SET search_path = notifications, pg_temp
                AS $$
                    SELECT n.tenant_id, n.id FROM notifications.notifications n
                    LEFT JOIN notifications.workspace_settings w ON w.tenant_id = n.tenant_id
                    WHERE n.type IN ('handoff', 'orderRequest')
                      AND n.requires_action AND n.resolved_at IS NULL AND n.escalated_at IS NULL
                      AND n.created_at <= p_before AND n.created_at > p_after
                      AND COALESCE(w.escalate_to, 'owner') <> 'nobody'
                      AND NOT EXISTS (
                          SELECT 1 FROM notifications.notification_states s
                          WHERE s.notification_id = n.id AND (s.read_at IS NOT NULL OR s.snoozed_until IS NOT NULL))
                      AND NOT EXISTS (
                          SELECT 1 FROM notifications.member_settings m
                          WHERE m.tenant_id = n.tenant_id AND m.read_all_at >= n.created_at
                            AND (n.recipient_user_id IS NULL OR m.user_id = n.recipient_user_id))
                    ORDER BY n.created_at
                    LIMIT LEAST(GREATEST(p_limit, 0), 100)
                $$;
                """);
            migrationBuilder.Sql("REVOKE ALL ON FUNCTION notifications.due_escalations(timestamptz, timestamptz, integer) FROM PUBLIC;");
            migrationBuilder.Sql($"GRANT EXECUTE ON FUNCTION notifications.due_escalations(timestamptz, timestamptz, integer) TO {RlsMigrationExtensions.AppRole};");

            // SEC-44 retention for all workspaces (owner decision 6): resolved notifications, and the read-only
            // ones (mention, assigned), 90 days on. Their read states go with them (cascade).
            migrationBuilder.Sql(
                """
                CREATE FUNCTION notifications.purge_old(p_before timestamptz)
                RETURNS integer
                LANGUAGE sql VOLATILE SECURITY DEFINER
                SET search_path = notifications, pg_temp
                AS $$
                    WITH purged AS (
                        DELETE FROM notifications.notifications
                        WHERE (resolved_at IS NOT NULL AND resolved_at < p_before)
                           OR (NOT requires_action AND created_at < p_before)
                        RETURNING 1
                    )
                    SELECT count(*)::integer FROM purged;
                $$;
                """);
            migrationBuilder.Sql("REVOKE ALL ON FUNCTION notifications.purge_old(timestamptz) FROM PUBLIC;");
            migrationBuilder.Sql($"GRANT EXECUTE ON FUNCTION notifications.purge_old(timestamptz) TO {RlsMigrationExtensions.AppRole};");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP FUNCTION notifications.purge_old(timestamptz);");
            migrationBuilder.Sql("DROP FUNCTION notifications.due_escalations(timestamptz, timestamptz, integer);");

            migrationBuilder.DropTable(
                name: "event_preferences",
                schema: "notifications");

            migrationBuilder.DropTable(
                name: "workspace_settings",
                schema: "notifications");

            migrationBuilder.DropIndex(
                name: "ix_notifications_escalation_due",
                schema: "notifications",
                table: "notifications");

            migrationBuilder.DropColumn(
                name: "escalated_at",
                schema: "notifications",
                table: "notifications");

            migrationBuilder.DropColumn(
                name: "daily_summary_at",
                schema: "notifications",
                table: "member_settings");

            migrationBuilder.DropColumn(
                name: "daily_summary_email",
                schema: "notifications",
                table: "member_settings");

            migrationBuilder.DropColumn(
                name: "do_not_disturb_until",
                schema: "notifications",
                table: "member_settings");

            migrationBuilder.DropColumn(
                name: "missed_urgent_email",
                schema: "notifications",
                table: "member_settings");

            migrationBuilder.DropColumn(
                name: "quiet_days",
                schema: "notifications",
                table: "member_settings");

            migrationBuilder.DropColumn(
                name: "quiet_from",
                schema: "notifications",
                table: "member_settings");

            migrationBuilder.DropColumn(
                name: "quiet_hours_on",
                schema: "notifications",
                table: "member_settings");

            migrationBuilder.DropColumn(
                name: "quiet_to",
                schema: "notifications",
                table: "member_settings");

            migrationBuilder.DropColumn(
                name: "time_zone",
                schema: "notifications",
                table: "member_settings");
        }
    }
}
