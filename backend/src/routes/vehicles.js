import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../lib/db.js';
import { vehicles, owners } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';

export const vehiclesRouter = Router();

vehiclesRouter.use(requireAuth);

// GET /api/vehicles/lookup?plate=B1234XYZ
// Used at entry: if the plate is known, auto-confirm the owner's name.
// If unknown, the client must collect full owner data and POST /api/vehicles.
vehiclesRouter.get('/lookup', async (req, res) => {
  const { plate } = req.query;
  if (!plate) return res.status(400).json({ error: 'plate query param is required' });

  const [row] = await db
    .select({
      vehicleId: vehicles.id,
      plateNumber: vehicles.plateNumber,
      visitCount: vehicles.visitCount,
      ownerFullName: owners.fullName,
      ownerPhone: owners.phone,
    })
    .from(vehicles)
    .innerJoin(owners, eq(vehicles.ownerId, owners.id))
    .where(eq(vehicles.plateNumber, String(plate).toUpperCase()))
    .limit(1);

  if (!row) return res.json({ known: false });
  res.json({
    known: true,
    vehicleId: row.vehicleId,
    plateNumber: row.plateNumber,
    visitCount: row.visitCount,
    owner: { fullName: row.ownerFullName, phone: row.ownerPhone },
  });
});

// POST /api/vehicles - register a new plate + owner (first-time entry)
vehiclesRouter.post('/', async (req, res) => {
  const { plateNumber, fullName, phone } = req.body;
  if (!plateNumber || !fullName || !phone) {
    return res.status(400).json({ error: 'plateNumber, fullName, and phone are required' });
  }

  const plate = String(plateNumber).toUpperCase();
  const [existing] = await db.select().from(vehicles).where(eq(vehicles.plateNumber, plate)).limit(1);
  if (existing) return res.status(409).json({ error: 'Plate already registered' });

  const result = await db.transaction(async (tx) => {
    const [owner] = await tx.insert(owners).values({ fullName, phone }).returning();
    const [vehicle] = await tx
      .insert(vehicles)
      .values({ plateNumber: plate, ownerId: owner.id, visitCount: 0 })
      .returning();
    return { vehicle, owner };
  });

  res.status(201).json({
    vehicleId: result.vehicle.id,
    plateNumber: result.vehicle.plateNumber,
    owner: result.owner,
  });
});
