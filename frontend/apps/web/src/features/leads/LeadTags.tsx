import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@nihasdesk/ui';
import { Plus, Tag, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSetLeadTags, useTags, type LeadSummary } from './api';
import { NewTagDialog } from './NewTagDialog';

/** The lead's tags in the drawer: remove one with its ×, add one from the list or a new one. */
export function LeadTags({
  lead,
  onError,
}: {
  lead: Pick<LeadSummary, 'id' | 'tags'>;
  onError: (error: unknown) => void;
}) {
  const { t } = useTranslation();
  const { data: all = [] } = useTags();
  const setTags = useSetLeadTags();
  const [creating, setCreating] = useState(false);
  const ids = lead.tags.map((tag) => tag.id);
  const others = all.filter((tag) => !ids.includes(tag.id));
  const save = (tagIds: string[]) => setTags.mutate({ id: lead.id, tagIds }, { onError });

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <ul aria-label={t('leads.tagsHeading')} className="contents">
        {lead.tags.map((tag) => (
          <li
            key={tag.id}
            className="inline-flex h-6.5 items-center gap-0.5 rounded-md border bg-subtle pr-0.5 pl-2 text-xs font-medium"
          >
            {tag.name}
            <button
              type="button"
              aria-label={t('leads.drawer.removeTag', { tag: tag.name })}
              disabled={setTags.isPending}
              onClick={() => save(ids.filter((id) => id !== tag.id))}
              className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3" strokeWidth={2.25} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <DropdownMenu>
        <DropdownMenuTrigger className="inline-flex h-6.5 items-center gap-1 rounded-md border border-dashed px-2 text-xs font-medium text-secondary-foreground hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Plus className="size-3" strokeWidth={2.25} aria-hidden="true" />
          {t('leads.bulk.addTag')}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 w-56 overflow-y-auto">
          {others.map((tag) => (
            <DropdownMenuItem key={tag.id} onSelect={() => save([...ids, tag.id])}>
              <Tag aria-hidden="true" />
              <span className="truncate">{tag.name}</span>
            </DropdownMenuItem>
          ))}
          {others.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem onSelect={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            {t('leads.newTag')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {creating && (
        <NewTagDialog onClose={() => setCreating(false)} onCreated={(tag) => save([...ids, tag.id])} />
      )}
    </div>
  );
}
