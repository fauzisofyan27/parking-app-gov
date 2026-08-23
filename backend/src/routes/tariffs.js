import { Router } from 'express';
import { eq, and, desc } from 'drizzle-orm';
import { db } from '../lib/db.js';
import { tariffSchemes } from '../db/schema.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const tariffsRouter = Router();

tariffsRouter.use(requireAuth);

const RULE_KEYS = ['perHour', 'upTo6h', 'upTo12h', 'upTo24h', 'extraDay'];

function validateRules(rules) {
  if (!rules || typeof rules !== 'object') return 'rules must be an object';
  for (const key of RULE_KEYS) {
    if (typeof rules[key] !== 'number' || rules[key] < 0) {
      return `rules.${key} must be a non-negative number`;
    }
  }
  return null;
}

// GET /api/tariffs?siteId=...
tariffsRouter.get('/', async (req, res) => {
  const { siteId } = req.query;
  const rows = siteId
    ? await db
        .select()
        .from(tariffSchemes)
        .where(eq(tariffSchemes.siteId, String(siteId)))
        .orderBy(desc(tariffSchemes.createdAt))
    : await db.select().from(tariffSchemes).orderBy(desc(tariffSchemes.createdAt));
  res.json(rows);
});

// POST /api/tariffs - create/replace the active tariff scheme for a site (superadmin only)
tariffsRouter.post('/', requireRole('SUPERADMIN'), async (req, res) => {
  const { siteId, name, rules } = req.body;
  if (!siteId || !name) return res.status(400).json({ error: 'siteId and name are required' });

  const ruleError = validateRules(rules);
  if (ruleError) return res.status(400).json({ error: ruleError });

  const created = await db.transaction(async (tx) => {
    await tx
      .update(tariffSchemes)
      .set({ isActive: false })
      .where(and(eq(tariffSchemes.siteId, siteId), eq(tariffSchemes.isActive, true)));

    const [scheme] = await tx
      .insert(tariffSchemes)
      .values({ siteId, name, rules, isActive: true })
      .returning();
    return scheme;
  });

  res.status(201).json(created);
});
