import { Router } from 'express';
import { eq, and, desc, sql } from 'drizzle-orm';
import { db } from '../lib/db.js';
import { transactions, vehicles, owners, tariffSchemes } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';
import { calculateFare } from '../services/tariffEngine.js';

export const transactionsRouter = Router();

transactionsRouter.use(requireAuth);

// POST /api/transactions/entry  { siteId, vehicleId }
// Opens a transaction, bumps the vehicle's loyalty visit count, and
// broadcasts a real-time "vehicle entered" event to that site's room.
transactionsRouter.post('/entry', async (req, res) => {
  const { siteId, vehicleId } = req.body;
  if (!siteId || !vehicleId) {
    return res.status(400).json({ error: 'siteId and vehicleId are required' });
  }

  const [tariffScheme] = await db
    .select()
    .from(tariffSchemes)
    .where(and(eq(tariffSchemes.siteId, siteId), eq(tariffSchemes.isActive, true)))
    .limit(1);
  if (!tariffScheme) {
    return res.status(400).json({ error: 'No active tariff scheme for this site' });
  }

  const transaction = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(transactions)
      .values({
        siteId,
        vehicleId,
        tariffSchemeId: tariffScheme.id,
        handledByUserId: req.user.id,
        status: 'OPEN',
      })
      .returning();

    await tx
      .update(vehicles)
      .set({ visitCount: sql`${vehicles.visitCount} + 1` })
      .where(eq(vehicles.id, vehicleId));

    return created;
  });

  const [vehicle] = await db
    .select({
      plateNumber: vehicles.plateNumber,
      visitCount: vehicles.visitCount,
      ownerFullName: owners.fullName,
      ownerPhone: owners.phone,
    })
    .from(vehicles)
    .innerJoin(owners, eq(vehicles.ownerId, owners.id))
    .where(eq(vehicles.id, vehicleId));

  const payload = { ...transaction, vehicle };
  req.app.get('io').to(`site:${siteId}`).emit('transaction:entry', payload);
  res.status(201).json(payload);
});

// POST /api/transactions/:id/exit
// Closes a transaction, calculates the fare via the tariff engine, and
// broadcasts the closed transaction (struk data) in real time.
transactionsRouter.post('/:id/exit', async (req, res) => {
  const { id } = req.params;

  const [row] = await db
    .select({
      transaction: transactions,
      tariffRules: tariffSchemes.rules,
      plateNumber: vehicles.plateNumber,
      ownerFullName: owners.fullName,
      ownerPhone: owners.phone,
    })
    .from(transactions)
    .innerJoin(vehicles, eq(transactions.vehicleId, vehicles.id))
    .innerJoin(owners, eq(vehicles.ownerId, owners.id))
    .leftJoin(tariffSchemes, eq(transactions.tariffSchemeId, tariffSchemes.id))
    .where(eq(transactions.id, id))
    .limit(1);

  if (!row) return res.status(404).json({ error: 'Transaction not found' });
  if (row.transaction.status !== 'OPEN') {
    return res.status(409).json({ error: 'Transaction is not open' });
  }
  if (!row.tariffRules) {
    return res.status(400).json({ error: 'Transaction has no associated tariff scheme' });
  }

  const exitTime = new Date();
  const amount = calculateFare(row.transaction.entryTime, exitTime, row.tariffRules);

  const [updated] = await db
    .update(transactions)
    .set({ exitTime, amount, status: 'CLOSED' })
    .where(eq(transactions.id, id))
    .returning();

  const payload = {
    ...updated,
    vehicle: { plateNumber: row.plateNumber, owner: { fullName: row.ownerFullName, phone: row.ownerPhone } },
  };
  req.app.get('io').to(`site:${updated.siteId}`).emit('transaction:exit', payload);
  res.json(payload);
});

// GET /api/transactions?siteId=...&status=OPEN
transactionsRouter.get('/', async (req, res) => {
  const { siteId, status } = req.query;
  const conditions = [
    siteId ? eq(transactions.siteId, String(siteId)) : undefined,
    status ? eq(transactions.status, String(status)) : undefined,
  ].filter(Boolean);

  const rows = await db
    .select({
      transaction: transactions,
      plateNumber: vehicles.plateNumber,
      ownerFullName: owners.fullName,
    })
    .from(transactions)
    .innerJoin(vehicles, eq(transactions.vehicleId, vehicles.id))
    .innerJoin(owners, eq(vehicles.ownerId, owners.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(transactions.entryTime))
    .limit(100);

  res.json(
    rows.map((r) => ({
      ...r.transaction,
      vehicle: { plateNumber: r.plateNumber, owner: { fullName: r.ownerFullName } },
    }))
  );
});
