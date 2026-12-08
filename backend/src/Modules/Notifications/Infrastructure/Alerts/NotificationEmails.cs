using System.Globalization;
using System.Text.Encodings.Web;
using Nihasdesk.Infrastructure.Email;
using Nihasdesk.Modules.Notifications.Contracts;

namespace Nihasdesk.Modules.Notifications.Infrastructure.Alerts;

/// <summary>What happened, for the daily summary (counts only, never names, owner decision 3 of PR 3).</summary>
internal sealed record DailyCounts(int Open, int New, int Resolved, int Escalated)
{
    public bool IsEmpty => Open == 0 && New == 0 && Resolved == 0 && Escalated == 0;
}

/// <summary>
/// Notification emails in Italian and English (PRD 4.13). Who and where only: the type, at most the customer's
/// first name and the channel, never message text (SEC-37). Every dynamic value is HTML-encoded (SEC-02).
/// </summary>
internal static class NotificationEmails
{
    public static EmailMessage New(string to, string language, string type, string? name, string? channel, string link)
    {
        var it = IsItalian(language);
        var what = What(type, it);
        var subject = name is null ? what : $"{what} · {name}";
        var body = Line(it, what, name, channel);
        return Render(to, subject, it ? "Ciao," : "Hi,", body, it ? "Apri" : "Open", link, Footer(it));
    }

    public static EmailMessage MissedUrgent(string to, string language, string type, string? name, string? channel, int minutes, string link)
    {
        var it = IsItalian(language);
        var what = What(type, it);
        var subject = it ? $"Nessuno ha ancora risposto: {what}" : $"Nobody has picked this up: {what}";
        var body = Line(it, what, name, channel) + (it
            ? $" Nessuno del team l'ha letto in {minutes} minuti."
            : $" Nobody on the team has read it in {minutes} minutes.");
        return Render(to, subject, it ? "Ciao," : "Hi,", body, it ? "Apri" : "Open", link, Footer(it));
    }

    public static EmailMessage DailySummary(string to, string language, DailyCounts counts, string link)
    {
        var it = IsItalian(language);
        var subject = it ? "Il tuo riepilogo di Nihasdesk" : "Your Nihasdesk summary";
        var body = it
            ? $"Nelle ultime 24 ore: {counts.New} nuove notifiche, {counts.Resolved} chiuse, {counts.Escalated} segnalate al titolare. Ora aspettano una persona: {counts.Open}."
            : $"In the last 24 hours: {counts.New} new notifications, {counts.Resolved} closed, {counts.Escalated} sent on to the owner. Waiting for a person now: {counts.Open}.";
        return Render(to, subject, it ? "Buongiorno," : "Good morning,", body, it ? "Apri le notifiche" : "Open notifications", link, Footer(it));
    }

    private static string Line(bool it, string what, string? name, string? channel)
    {
        var who = name ?? (it ? "Un cliente" : "A customer");
        var where = channel is null ? string.Empty : string.Create(CultureInfo.InvariantCulture, $" ({Channel(channel)})");
        return it ? $"{what}: {who}{where}." : $"{what}: {who}{where}.";
    }

    private static string What(string type, bool it) => type switch
    {
        NotificationTypes.Handoff => it ? "Un cliente chiede una persona" : "A customer needs a person",
        NotificationTypes.OrderRequest => it ? "Richiesta d'ordine da approvare" : "Order request to approve",
        NotificationTypes.HotLead => it ? "Lead caldo" : "Hot lead",
        NotificationTypes.FollowUpDue => it ? "Follow-up da fare" : "Follow-up due",
        NotificationTypes.WaitingTooLong => it ? "Un cliente aspetta da troppo" : "A customer is waiting too long",
        NotificationTypes.AiReview => it ? "L'AI non è sicura" : "The AI isn't sure",
        NotificationTypes.Mention => it ? "Sei stato menzionato" : "You were mentioned",
        NotificationTypes.Assigned => it ? "Conversazione assegnata a te" : "Conversation assigned to you",
        _ => it ? "Nuova notifica" : "New notification",
    };

    private static string Channel(string channel) => channel switch
    {
        "messenger" => "Messenger",
        "instagram" => "Instagram",
        "whatsapp" => "WhatsApp",
        "website" => "Website chat",
        _ => channel,
    };

    private static string Footer(bool it) => it
        ? "Scegli quali email ricevere in Impostazioni → Notifiche."
        : "Choose which emails you get in Settings → Notifications.";

    private static bool IsItalian(string? language) => string.Equals(language, "it", StringComparison.OrdinalIgnoreCase);

    private static EmailMessage Render(string to, string subject, string greeting, string body, string action, string link, string footer)
    {
        var text = $"{greeting}\n\n{body}\n\n{action}: {link}\n\n{footer}\n";
        var html = $"""
            <!doctype html>
            <html><body style="font-family:Inter,Arial,sans-serif;color:#1c1b19;line-height:1.5">
            <p>{Encode(greeting)}</p>
            <p>{Encode(body)}</p>
            <p><a href="{Encode(link)}" style="display:inline-block;background:#7c3aed;color:#ffffff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">{Encode(action)}</a></p>
            <p style="color:#76726b;font-size:13px">{Encode(footer)}</p>
            </body></html>
            """;
        return new EmailMessage(to, subject, text, html);
    }

    private static string Encode(string value) => HtmlEncoder.Default.Encode(value);
}
