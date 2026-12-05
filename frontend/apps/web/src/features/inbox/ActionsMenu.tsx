import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuHint,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@nihasdesk/ui';
import { ClipboardList, ImageUp, MessageSquareText, Plus, ShoppingBag } from 'lucide-react';
import { Fragment, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

export type Action = 'products' | 'order' | 'savedReply' | 'photo';

/**
 * The composer's + menu (PRD 4.4): Send products, Create order, Saved reply, Send photo. An action
 * can be switched off with a reason, shown under it (design canvas "Dropdowns"). Radix handles the
 * keys: arrows move, Enter picks, Esc closes and focus returns to +.
 */
export function ActionsMenu({
  onPick,
  unavailable = {},
}: {
  onPick: (action: Action) => void;
  /** Actions that can't be used now, with the reason shown instead. */
  unavailable?: Partial<Record<Action, string>>;
}) {
  const { t } = useTranslation();
  const hintId = useId();
  // A pick moves focus on its own (the reply box, a picker, a dialog), so + must not take it back.
  const picked = useRef(false);

  const entries: { action: Action; label: string; icon: typeof Plus; shortcut?: string }[] = [
    { action: 'products', label: t('actions.sendProducts'), icon: ShoppingBag },
    { action: 'order', label: t('actions.createOrder'), icon: ClipboardList },
    { action: 'savedReply', label: t('actions.savedReply'), icon: MessageSquareText, shortcut: '/' },
    { action: 'photo', label: t('actions.sendPhoto'), icon: ImageUp },
  ];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="icon" aria-label={t('actions.open')}>
          <Plus aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="start"
        onCloseAutoFocus={(event) => {
          if (picked.current) event.preventDefault();
          picked.current = false;
        }}
      >
        {entries.map(({ action, label, icon: Icon, shortcut }) => {
          const reason = unavailable[action];
          return (
            <Fragment key={action}>
              <DropdownMenuItem
                disabled={!!reason}
                aria-describedby={reason ? `${hintId}-${action}` : undefined}
                onSelect={() => {
                  picked.current = action !== 'photo';
                  onPick(action);
                }}
              >
                <Icon aria-hidden="true" />
                <span className="flex-1">{label}</span>
                {shortcut && <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut>}
              </DropdownMenuItem>
              {reason && <DropdownMenuHint id={`${hintId}-${action}`}>{reason}</DropdownMenuHint>}
            </Fragment>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
