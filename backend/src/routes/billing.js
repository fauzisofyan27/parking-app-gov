import { Router } from 'express';
import { eq, and, gte, lt, desc } from 'drizzle-orm';
import { db } from '../lib/db.js';
import { transactions, platformInvoices } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { calculatePlatformInvoiceAmount } from '../services/tariffEngine.js';

export const billingRouter = Router();

billingRouter.use(requireAuth);

// POST /api/billing/generate  { siteId, month, year }
// Generates (or refreshes the existing) month-end platform invoice for a
// site, based on how many transactions closed that month. Rp200/transaction.
// NOTE: the actual QRIS charge/payment link is created by the payment
// gateway integration (Midtrans/Xendit) in a later phase — this issues the
// invoice record the "Bayar Tagihan" button reads.
billingRouter.post('/generate', requireRole('SUPERADMIN'), async (req, res) => {
  const { siteId, month, year } = req.body;
  if (!siteId || !month || !year) {
    return res.status(400).json({ error: 'siteId, month, and year are required' });
  }

  const periodStart = new Date(Date.UTC(year, month - 1, 1));
  const periodEnd = new Date(Date.UTC(year, month, 1));

  const closedThisMonth = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        eq(transactions.siteId, siteId),
        eq(transactions.status, 'CLOSED'),
        gte(transactions.exitTime, periodStart),
        lt(transactions.exitTime, periodEnd)
      )
    );

  const transactionCount = closedThisMonth.length;
  const amountDue = calculatePlatformInvoiceAmount(transactionCount);

  const [invoice] = await db
    .insert(platformInvoices)
    .values({ siteId, periodMonth: month, periodYear: year, transactionCount, amountDue })
    .onConflictDoUpdate({
      target: [platformInvoices.siteId, platformInvoices.periodMonth, platformInvoices.periodYear],
      set: { transactionCount, amountDue },
    })
    .returning();

  res.json(invoice);
});

// GET /api/billing?siteId=...
billingRouter.get('/', async (req, res) => {
  const { siteId } = req.query;
  const rows = siteId
    ? await db
        .select()
        .from(platformInvoices)
        .where(eq(platformInvoices.siteId, String(siteId)))
        .orderBy(desc(platformInvoices.periodYear), desc(platformInvoices.periodMonth))
    : await db
        .select()
        .from(platformInvoices)
        .orderBy(desc(platformInvoices.periodYear), desc(platformInvoices.periodMonth));
  res.json(rows);
});
