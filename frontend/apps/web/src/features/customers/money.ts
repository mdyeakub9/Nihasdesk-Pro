import { formatMoney } from '../catalog/money';
import type { CustomerSummary } from './api';

/** The customer's total, or a dash before the first confirmed order. */
export function spentText(customer: Pick<CustomerSummary, 'totalSpent' | 'currency'>, language: string) {
  return customer.currency ? formatMoney(customer.totalSpent, customer.currency, language) : '—';
}
