import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { requests } from '../../db/schema.ts';
import { confirmPaymentAndIssue } from '../services/payments.ts';
import { verifyPayPalWebhook } from '../services/paypal.ts';

export const webhooksRouter = Router();

webhooksRouter.post('/paypal', async (req, res, next) => {
  try {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(
          typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}),
          'utf8',
        );

    const valid = await verifyPayPalWebhook(req.headers, rawBody);
    if (!valid) {
      res.status(401).json({ error: 'Firma de webhook PayPal inválida.' });
      return;
    }

    const event = JSON.parse(rawBody.toString('utf8')) as {
      event_type?: string;
      resource?: {
        id?: string;
        supplementary_data?: { related_ids?: { order_id?: string } };
      };
    };

    if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
      const orderId =
        event.resource?.supplementary_data?.related_ids?.order_id ??
        event.resource?.id;

      if (orderId) {
        const [reqRow] = await db
          .select()
          .from(requests)
          .where(eq(requests.paymentRef, orderId));

        if (reqRow && reqRow.paymentStatus !== 'PAID') {
          await confirmPaymentAndIssue({
            requestId: reqRow.id,
            confirmedById: 'paypal-webhook',
          });
        }
      }
    }

    res.json({ received: true });
  } catch (err) {
    next(err);
  }
});
