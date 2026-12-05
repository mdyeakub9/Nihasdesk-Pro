import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldError,
  Label,
  Textarea,
} from '@nihasdesk/ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRejectOrder } from './api';
import { orderErrorMessage } from './errors';

/** Rejecting a request needs a reason the team can read later (PRD 4.9); no stock is taken. */
export function RejectOrderDialog({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const reject = useRejectOrder(orderId);
  const [reason, setReason] = useState('');
  const reasonId = useId();

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="sm">
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim()) reject.mutate(reason.trim(), { onSuccess: onClose });
          }}
        >
          <DialogHeader closeLabel={t('actions.close')}>
            <DialogTitle>{t('orders.reject.title')}</DialogTitle>
            <DialogDescription>{t('orders.reject.description')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-2">
            <Label htmlFor={reasonId}>{t('orders.detail.reason')}</Label>
            <Textarea id={reasonId} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
            {reject.error && <FieldError>{orderErrorMessage(reject.error, t)}</FieldError>}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('orders.cancel')}
            </Button>
            <Button type="submit" variant="destructive" disabled={!reason.trim() || reject.isPending}>
              {t('orders.detail.confirmReject')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
