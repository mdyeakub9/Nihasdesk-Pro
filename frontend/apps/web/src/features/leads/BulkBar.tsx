import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@nihasdesk/ui';
import { CircleDot, Plus, Tag, Tags, UserRound, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Member } from '../team/api';
import { useBulkLeads, useTags, type BulkAction } from './api';
import { OwnerMenuItems, StatusMenuItems } from './LeadMenus';

function BarMenu({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-medium hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-50 [&_svg]:size-3.5">
        {icon}
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="center" className="max-h-80 w-60 overflow-y-auto">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * One change for the chosen leads (design canvas "Leads · three selected"): a dark bar at the bottom
 * of the panel. The server takes up to 100 at once and skips IDs it doesn't know (SEC-06).
 */
export function BulkBar({
  ids,
  members,
  myId,
  onDone,
  onNewTag,
  onError,
}: {
  ids: string[];
  members: Member[];
  myId: string | undefined;
  onDone: () => void;
  onNewTag: () => void;
  onError: (error: unknown) => void;
}) {
  const { t } = useTranslation();
  const bulk = useBulkLeads();
  const { data: tags = [] } = useTags();
  const run = (action: BulkAction) =>
    bulk.mutate({ contactIds: ids, ...action }, { onSuccess: onDone, onError });

  return (
    <div
      role="toolbar"
      aria-label={t('leads.bulk.label')}
      className="absolute bottom-5 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-xl bg-foreground py-1.5 pr-1.5 pl-3.5 text-sm whitespace-nowrap text-background shadow-popover"
    >
      <span className="mr-2 font-semibold" aria-live="polite">
        {t('leads.bulk.selected', { count: ids.length })}
      </span>
      <span aria-hidden="true" className="mr-1 h-5 w-px bg-white/20" />
      <BarMenu icon={<CircleDot aria-hidden="true" />} label={t('leads.bulk.status')}>
        <StatusMenuItems onPick={(change) => run({ action: 'status', ...change })} />
      </BarMenu>
      <BarMenu icon={<UserRound aria-hidden="true" />} label={t('leads.bulk.owner')}>
        <OwnerMenuItems members={members} myId={myId} onPick={(userId) => run({ action: 'owner', userId })} />
      </BarMenu>
      <BarMenu icon={<Tag aria-hidden="true" />} label={t('leads.bulk.addTag')}>
        {tags.map((tag) => (
          <DropdownMenuItem key={tag.id} onSelect={() => run({ action: 'add_tag', tagId: tag.id })}>
            <Tag aria-hidden="true" />
            <span className="truncate">{tag.name}</span>
          </DropdownMenuItem>
        ))}
        {tags.length > 0 && <DropdownMenuSeparator />}
        <DropdownMenuItem onSelect={onNewTag}>
          <Plus aria-hidden="true" />
          {t('leads.newTag')}
        </DropdownMenuItem>
      </BarMenu>
      {tags.length > 0 && (
        <BarMenu icon={<Tags aria-hidden="true" />} label={t('leads.bulk.removeTag')}>
          {tags.map((tag) => (
            <DropdownMenuItem key={tag.id} onSelect={() => run({ action: 'remove_tag', tagId: tag.id })}>
              <Tag aria-hidden="true" />
              <span className="truncate">{tag.name}</span>
            </DropdownMenuItem>
          ))}
        </BarMenu>
      )}
      <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-white/20" />
      <button
        type="button"
        onClick={onDone}
        aria-label={t('leads.bulk.clear')}
        className="flex size-8 items-center justify-center rounded-lg hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
