import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldError,
  Input,
  Label,
} from '@nihasdesk/ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authErrorMessage, isErrorCode } from '../auth/errors';
import { useCreateTag, type TagWithCount } from './api';

/** Names are unique in the workspace, ignoring case, up to 30 characters (ADR 0034 §4b). */
export const tagNameMaxLength = 30;

function tagError(error: unknown, t: (key: string) => string) {
  if (isErrorCode(error, 'tag.exists')) return t('leads.tagErrors.exists');
  if (isErrorCode(error, 'tag.limit')) return t('leads.tagErrors.limit');
  return null;
}

/** Any member may create a tag (owner decision 1); `onCreated` gets it, e.g. to put it on the chosen leads. */
export function NewTagDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated?: (tag: TagWithCount) => void;
}) {
  const { t } = useTranslation();
  const create = useCreateTag();
  const [name, setName] = useState('');
  const id = useId();
  const clean = name.trim();

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="sm">
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            if (!clean) return;
            create.mutate(clean, {
              onSuccess: (tag) => {
                onCreated?.(tag);
                onClose();
              },
            });
          }}
        >
          <DialogHeader closeLabel={t('actions.close')}>
            <DialogTitle>{t('leads.newTag')}</DialogTitle>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-2">
            <Label htmlFor={id}>{t('leads.tagName')}</Label>
            <Input
              id={id}
              value={name}
              maxLength={tagNameMaxLength}
              autoFocus
              onChange={(event) => setName(event.target.value)}
            />
            {create.error && (
              <FieldError>{tagError(create.error, t) ?? authErrorMessage(create.error, t)}</FieldError>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('orders.cancel')}
            </Button>
            <Button type="submit" disabled={!clean || create.isPending}>
              {t('leads.createTag')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
