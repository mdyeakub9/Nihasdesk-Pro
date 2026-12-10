import { isErrorCode } from '../auth/errors';

/** Names are unique in the workspace, ignoring case, up to 30 characters (ADR 0034 §4b). */
export const tagNameMaxLength = 30;

/** The tag API's own errors in words; null for any other error. */
export function tagError(error: unknown, t: (key: string) => string) {
  if (isErrorCode(error, 'tag.exists')) return t('leads.tagErrors.exists');
  if (isErrorCode(error, 'tag.limit')) return t('leads.tagErrors.limit');
  return null;
}
