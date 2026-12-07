import { Repeat, Tag, UserRoundCheck, Users, UsersRound, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ChannelIcon } from '../../components/ChannelIcon';
import { MenuItem } from '../inbox/InboxMenu';
import { channels, type Channel } from '../inbox/types';
import { useTags } from '../leads/api';
import { useSession } from '../session/useSession';
import {
  canMergeCustomers,
  customerTabs,
  useCustomerCounts,
  useDuplicates,
  type CustomerScope,
  type CustomerTab,
} from './api';

const tabIcons: Record<CustomerTab, LucideIcon> = {
  customers: UserRoundCheck,
  repeat: Repeat,
  all: Users,
};

const channelFilters: Channel[] = [...channels, 'website'];

/**
 * The Customers page's own menu on the canvas (design canvas "Customers"): the tabs with counts, then
 * customers by channel and by tag, and for Owner and Admin the possible duplicates. One is picked at a
 * time; `scope` is null while the duplicates show.
 */
export function CustomersMenu({
  scope,
  onScope,
  onDuplicates,
}: {
  scope: CustomerScope | null;
  onScope: (scope: CustomerScope) => void;
  onDuplicates: () => void;
}) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const canMerge = canMergeCustomers(session?.role);
  const { data: duplicates } = useDuplicates(canMerge);
  const { data: counts } = useCustomerCounts();
  const { data: tags = [] } = useTags();
  const heading = 'px-2.5 pt-5 pb-1.5 text-2xs font-semibold tracking-wide text-muted-foreground uppercase';

  return (
    <div className="flex h-full flex-col overflow-y-auto px-1 py-1">
      <h2 className="px-2.5 pt-1 pb-2.5 text-lg font-bold tracking-tight">{t('nav.customers')}</h2>
      <h3 id="customer-tabs-heading" className="sr-only">
        {t('customers.viewsHeading')}
      </h3>
      <div role="group" aria-labelledby="customer-tabs-heading" className="flex flex-col gap-0.5">
        {customerTabs.map((tab) => {
          const Icon = tabIcons[tab];
          return (
            <MenuItem
              key={tab}
              pressed={scope?.kind === tab}
              onClick={() => onScope({ kind: tab })}
              icon={<Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
              label={t(`customers.tabs.${tab}`)}
              count={counts?.[tab] ?? 0}
            />
          );
        })}
      </div>

      <h3 id="customer-channels-heading" className={heading}>
        {t('customers.channelsHeading')}
      </h3>
      <div role="group" aria-labelledby="customer-channels-heading" className="flex flex-col gap-0.5">
        {channelFilters.map((channel) => (
          <MenuItem
            key={channel}
            compact
            pressed={scope?.kind === 'channel' && scope.channel === channel}
            onClick={() => onScope({ kind: 'channel', channel })}
            icon={<ChannelIcon channel={channel} size={16} />}
            label={t(`channels.${channel}`)}
          />
        ))}
      </div>

      {tags.length > 0 && (
        <>
          <h3 id="customer-tags-heading" className={heading}>
            {t('leads.tagsHeading')}
          </h3>
          <div role="group" aria-labelledby="customer-tags-heading" className="flex flex-col gap-0.5">
            {tags.map((tag) => (
              <MenuItem
                key={tag.id}
                compact
                pressed={scope?.kind === 'tag' && scope.tagId === tag.id}
                onClick={() => onScope({ kind: 'tag', tagId: tag.id })}
                icon={<Tag className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
                label={tag.name}
              />
            ))}
          </div>
        </>
      )}

      {canMerge && (
        <div className="mt-4 border-t pt-3">
          <MenuItem
            compact
            pressed={scope === null}
            onClick={onDuplicates}
            icon={<UsersRound className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
            label={t('customers.duplicates.title')}
            count={duplicates?.length ?? 0}
          />
        </div>
      )}
    </div>
  );
}
