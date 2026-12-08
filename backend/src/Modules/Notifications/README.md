# Notifications module

See docs/architecture.md. Layout: Domain/, Features/<UseCase>/, Infrastructure/, Contracts/, NotificationsModule.cs

The team's notification center (PRD 4.10, ADR 0036). Other modules raise and resolve notifications through
`Contracts/INotificationCenter`; Inbox pushes them to open dashboards through `Contracts/INotificationRealtime`
on its existing hub. Preferences, quiet hours, web push and email come in later PRs of the same Issue.
