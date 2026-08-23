import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db } from '../lib/db.js';
import { sites, users, tariffSchemes } from './schema.js';

// Minimal seed: one site, one superadmin login, and the example tariff
// scheme values given for the parking business (Rp per tier).
async function main() {
  const [site] = await db
    .insert(sites)
    .values({ name: 'Terminal Baranangsiang', code: 'BGR-01', city: 'Kota Bogor' })
    .returning();

  const adminHash = await bcrypt.hash('admin123', 10);
  await db.insert(users).values({
    name: 'Admin Dishub',
    phone: '081200000001',
    passwordHash: adminHash,
    role: 'SUPERADMIN',
    siteId: site.id,
  });

  const petugasHash = await bcrypt.hash('petugas123', 10);
  await db.insert(users).values({
    name: 'Petugas Lapangan',
    phone: '081200000002',
    passwordHash: petugasHash,
    role: 'PETUGAS',
    siteId: site.id,
  });

  await db.insert(tariffSchemes).values({
    siteId: site.id,
    name: 'Tarif Standar',
    rules: { perHour: 3000, upTo6h: 6000, upTo12h: 9000, upTo24h: 12000, extraDay: 12000 },
    isActive: true,
  });

  console.log('Seeded site:', site.id);
  console.log('Superadmin login: phone=081200000001 password=admin123');
  console.log('Petugas login:    phone=081200000002 password=petugas123');
  process.exit(0);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
