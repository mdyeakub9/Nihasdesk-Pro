using Microsoft.EntityFrameworkCore.Migrations;
using Nihasdesk.Infrastructure.Persistence;

#nullable disable

namespace Nihasdesk.Modules.Inbox.Infrastructure.Migrations
{
    /// <inheritdoc />
    // Additive only: an index and a lookup function.
    internal partial class AddWaitingConversations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "ix_conversations_waiting",
                schema: "inbox",
                table: "conversations",
                column: "last_inbound_at",
                filter: "status = 'waiting'");

            // The notification center's waiting-too-long job finds waiting customers of all workspaces
            // (ADR 0036 §6): IDs, channel and the time of the customer's last message, never message text.
            migrationBuilder.Sql(
                """
                CREATE FUNCTION inbox.waiting_conversations(p_before timestamptz, p_after timestamptz, p_limit integer)
                RETURNS TABLE (tenant_id uuid, conversation_id uuid, contact_id uuid, assignee_id uuid, channel text, waiting_since timestamptz)
                LANGUAGE sql STABLE SECURITY DEFINER
                SET search_path = inbox, pg_temp
                AS $$
                    SELECT c.tenant_id, c.id, c.contact_id, c.assignee_id, c.channel::text, c.last_inbound_at
                    FROM inbox.conversations c
                    WHERE c.status = 'waiting' AND c.last_inbound_at <= p_before AND c.last_inbound_at > p_after
                    ORDER BY c.last_inbound_at DESC
                    LIMIT LEAST(GREATEST(p_limit, 0), 500)
                $$;
                """);
            migrationBuilder.Sql("REVOKE ALL ON FUNCTION inbox.waiting_conversations(timestamptz, timestamptz, integer) FROM PUBLIC;");
            migrationBuilder.Sql($"GRANT EXECUTE ON FUNCTION inbox.waiting_conversations(timestamptz, timestamptz, integer) TO {RlsMigrationExtensions.AppRole};");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP FUNCTION inbox.waiting_conversations(timestamptz, timestamptz, integer);");

            migrationBuilder.DropIndex(
                name: "ix_conversations_waiting",
                schema: "inbox",
                table: "conversations");
        }
    }
}
