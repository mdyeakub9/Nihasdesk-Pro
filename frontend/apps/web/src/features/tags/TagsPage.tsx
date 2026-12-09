import { Button, EmptyState, FieldError, Input } from '@nihasdesk/ui';
import { Plus, Tag } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { authErrorMessage } from '../auth/errors';
import { canManageTags, useDeleteTag, useRenameTag, useTags, type TagWithCount } from '../leads/api';
import { NewTagDialog } from '../leads/NewTagDialog';
import { tagError, tagNameMaxLength } from '../leads/tagErrors';
import { useSession } from '../session/useSession';

function RenameForm({ tag, onDone }: { tag: TagWithCount; onDone: () => void }) {
  const { t } = useTranslation();
  const rename = useRenameTag();
  const [name, setName] = useState(tag.name);
  const clean = name.trim();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!clean) return;
    if (clean === tag.name) return onDone();
    rename.mutate({ id: tag.id, name: clean }, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-wrap items-center gap-2">
      <Input
        aria-label={t('leads.tagName')}
        value={name}
        maxLength={tagNameMaxLength}
        autoFocus
        className="h-8 max-w-64"
        onChange={(event) => setName(event.target.value)}
      />
      <Button type="submit" size="sm" disabled={!clean || rename.isPending}>
        {t('tags.save')}
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={onDone}>
        {t('tags.cancel')}
      </Button>
      {rename.error && (
        <FieldError className="basis-full">
          {tagError(rename.error, t) ?? authErrorMessage(rename.error, t)}
        </FieldError>
      )}
    </form>
  );
}

function TagRow({ tag, canManage }: { tag: TagWithCount; canManage: boolean }) {
  const { t } = useTranslation();
  const remove = useDeleteTag();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-3.5 py-2.5 last:border-b-0">
      {editing ? (
        <RenameForm tag={tag} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="flex min-w-40 flex-1 items-center gap-2">
            <span className="truncate rounded-md border bg-subtle px-2 py-0.5 text-xs font-medium">
              {tag.name}
            </span>
            <span className="text-xs text-muted-foreground">{t('tags.leadCount', { count: tag.leads })}</span>
          </div>
          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              {confirming ? (
                <>
                  <span className="text-xs">
                    {tag.leads > 0
                      ? t('tags.deleteConfirmUsed', { count: tag.leads })
                      : t('tags.deleteConfirm')}
                  </span>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(tag.id)}
                  >
                    {t('tags.delete')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                    {t('tags.cancel')}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={t('tags.renameTag', { tag: tag.name })}
                    onClick={() => setEditing(true)}
                  >
                    {t('tags.rename')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('tags.deleteTag', { tag: tag.name })}
                    onClick={() => setConfirming(true)}
                  >
                    {t('tags.delete')}
                  </Button>
                </>
              )}
              {remove.error && <FieldError>{authErrorMessage(remove.error, t)}</FieldError>}
            </div>
          )}
        </>
      )}
    </li>
  );
}

/**
 * Settings → Tags (Issue 185): the workspace's tags for leads and conversations. Every member sees
 * and creates them; Owner and Admin rename and delete (docs/standards/permissions.md, the API checks
 * the role again). The tag list is per workspace (SEC-06), never sent with a workspace id.
 */
export function TagsPage() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { data: tags = [], isPending } = useTags();
  const [creating, setCreating] = useState(false);
  const canManage = canManageTags(session?.role);

  // The page's title and intro are in the settings header.
  return (
    <div className="flex flex-col gap-3">
      <div>
        <Button onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" />
          {t('leads.newTag')}
        </Button>
      </div>
      {isPending ? (
        <p className="rounded-lg border px-4 py-3 text-sm text-muted-foreground" aria-busy="true">
          {t('tags.loading')}
        </p>
      ) : tags.length === 0 ? (
        <EmptyState
          as="h3"
          icon={Tag}
          title={t('tags.empty')}
          description={t('tags.emptyText')}
          className="rounded-lg border bg-surface"
        />
      ) : (
        <ul aria-label={t('settings.tags')} className="rounded-lg border bg-surface">
          {tags.map((tag) => (
            <TagRow key={tag.id} tag={tag} canManage={canManage} />
          ))}
        </ul>
      )}
      {creating && <NewTagDialog onClose={() => setCreating(false)} />}
    </div>
  );
}
