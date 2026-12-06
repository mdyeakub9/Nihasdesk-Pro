/** Lead statuses of a contact (ADR 0034), in the order the dashboard lists them. */
export const leadStatuses = ['new', 'warm', 'hot', 'customer', 'lost', 'support', 'spam'] as const;
export type LeadStatus = (typeof leadStatuses)[number];

/** Why a lead was lost; only with status "lost". */
export const lostReasons = ['price', 'no_stock', 'no_reply', 'bought_elsewhere', 'other'] as const;
export type LostReason = (typeof lostReasons)[number];

/**
 * Design canvas "Leads": the pill's tint and text, and the menu's dot. Warm is amber, hot red,
 * customer green, support blue, new the brand; lost and spam are grey and told apart by their word.
 */
export const leadPill: Record<LeadStatus, string> = {
  new: 'bg-selected text-selected-foreground',
  warm: 'bg-warning text-warning-foreground',
  hot: 'bg-destructive/10 text-destructive',
  customer: 'bg-success text-success-foreground',
  lost: 'bg-subtle text-secondary-foreground',
  support: 'bg-info text-info-foreground',
  spam: 'bg-subtle text-secondary-foreground',
};

export const leadDot: Record<LeadStatus, string> = {
  new: 'bg-primary',
  warm: 'bg-warning-foreground',
  hot: 'bg-destructive',
  customer: 'bg-success-foreground',
  lost: 'bg-muted-foreground',
  support: 'bg-info-foreground',
  spam: 'bg-disabled-foreground',
};

/** Owner and Admin download leads (docs/standards/permissions.md, `leads.export`); the API checks it again. */
export const canExportLeads = (role: string | undefined) => role === 'owner' || role === 'admin';
