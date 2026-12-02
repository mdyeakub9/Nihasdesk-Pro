import { Button } from '@nihasdesk/ui';
import { Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSession } from '../features/session/useSession';
import { useUiStore } from '../stores/ui-store';

/** Phones only: the rail is a drawer, so a slim bar opens it and names the workspace (ADR 0033). */
export function MobileBar() {
  const { t } = useTranslation();
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const { data: session } = useSession();

  return (
    <div className="flex h-12 shrink-0 items-center gap-2 px-2 md:hidden">
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleSidebar}
        aria-expanded={sidebarOpen}
        aria-controls="app-sidebar"
        aria-label={t('nav.toggleSidebar')}
      >
        <Menu aria-hidden="true" />
      </Button>
      {session && <span className="truncate text-sm font-semibold">{session.workspace.name}</span>}
    </div>
  );
}
