# Notifications module

See docs/architecture.md. Layout: Domain/, Features/<UseCase>/, Infrastructure/, Contracts/, NotificationsModule.cs

The team's notification center (PRD 4.10, ADR 0036). Other modules raise and resolve notifications through
`Contracts/INotificationCenter`; Inbox pushes them to open dashboards through `Contracts/INotificationRealtime`
on its existing hub. Members set their own alert settings, owner and admins the workspace rules
(`Features/Preferences`). `Infrastructure/Jobs/NotificationJobs` runs in the API once a minute: waiting too long
(Inbox finds waiting customers through `Contracts/IWaitingConversations`), escalation, and daily retention.
Web push and email come in PR 3 of the same Issue.
