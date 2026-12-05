import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@nihasdesk/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useCreateOrder, type Order } from './api';
import { OrderForm } from './OrderForm';

/** What is known before the form opens: the chat's contact, or nothing for an order taken by phone. */
export type OrderPrefill = {
  conversationId: string | null;
  customerName: string;
  phone: string;
  city: string;
};

const empty: OrderPrefill = { conversationId: null, customerName: '', phone: '', city: '' };

/**
 * Create a team order (PRD 4.4, 4.9), from a chat or from the Orders page: products, address and
 * zone; the total comes from the server. A person creates it, so it is confirmed and takes the
 * stock; an order from a chat sends the customer its summary there. The AI only creates requests.
 */
export function CreateOrderDialog({
  prefill = empty,
  onClose,
}: {
  prefill?: OrderPrefill;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useCreateOrder();
  const [created, setCreated] = useState<Order | null>(null);
  // The Dialog renders on <body>: it can be opened from the composer, and a <form> inside the
  // composer's <form> would make the browser submit (reload the page) instead of saving the order.
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      {/* Outside clicks don't close it, so a stray click never throws away a half-filled order. */}
      <DialogContent size="lg" onPointerDownOutside={(event) => event.preventDefault()}>
        <DialogHeader closeLabel={t('actions.close')}>
          <DialogTitle>{t('actions.order.title')}</DialogTitle>
          <DialogDescription>
            {t(prefill.conversationId ? 'actions.order.introChat' : 'actions.order.intro')}
          </DialogDescription>
        </DialogHeader>
        {created ? (
          <>
            <DialogBody role="status">
              <p>
                {t('actions.order.created', { number: created.number })}
                {created.conversationId && <> {t('actions.order.summarySent')}</>}
              </p>
            </DialogBody>
            <DialogFooter>
              <Button asChild variant="outline">
                <Link to={`/orders/${created.id}`}>{t('actions.order.open')}</Link>
              </Button>
              <Button onClick={onClose}>{t('actions.close')}</Button>
            </DialogFooter>
          </>
        ) : (
          <OrderForm
            initial={{
              conversationId: prefill.conversationId,
              customerName: prefill.customerName,
              phone: prefill.phone,
              street: '',
              postalCode: '',
              city: prefill.city,
              province: null,
              country: 'IT',
              shippingZoneId: '',
              notes: null,
            }}
            initialLines={[]}
            submitLabel={t('actions.order.create')}
            pending={create.isPending}
            error={create.error}
            onSubmit={(input) => create.mutate(input, { onSuccess: setCreated })}
            onCancel={onClose}
            inDialog
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
