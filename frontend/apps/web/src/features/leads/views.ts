import type { LeadCounts } from './api';

/** The menu's views above the statuses (design canvas "Leads"). */
export const leadViews = ['all', 'mine', 'unassigned', 'today'] as const;
export type LeadView = (typeof leadViews)[number];

export function viewCount(view: LeadView, counts: LeadCounts | undefined): number {
  if (!counts) return 0;
  switch (view) {
    case 'all':
      return Object.values(counts.byStatus).reduce((sum, n) => sum + n, 0);
    case 'mine':
      return counts.mine;
    case 'unassigned':
      return counts.unassigned;
    case 'today':
      return counts.followUpsDue;
  }
}
