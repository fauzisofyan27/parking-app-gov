import { Router } from 'express';
import { eq, asc } from 'drizzle-orm';
import { db } from '../lib/db.js';
import { sites } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const sitesRouter = Router();

sitesRouter.use(requireAuth);

// GET /api/sites - list all sites (superadmin sees all; petugas sees only their own)
sitesRouter.get('/', async (req, res) => {
  const rows =
    req.user.role === 'SUPERADMIN'
      ? await db.select().from(sites).orderBy(asc(sites.name))
      : await db.select().from(sites).where(eq(sites.id, req.user.siteId));
  res.json(rows);
});

// POST /api/sites - create a new site (superadmin only)
sitesRouter.post('/', requireRole('SUPERADMIN'), async (req, res) => {
  const { name, code, city, address } = req.body;
  if (!name || !code || !city) {
    return res.status(400).json({ error: 'name, code, and city are required' });
  }
  const [site] = await db.insert(sites).values({ name, code, city, address }).returning();
  res.status(201).json(site);
});
