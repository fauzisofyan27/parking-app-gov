import {
  pgTable,
  pgEnum,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { createId } from '../lib/id.js';

export const userRole = pgEnum('user_role', ['SUPERADMIN', 'PETUGAS']);
export const transactionStatus = pgEnum('transaction_status', ['OPEN', 'CLOSED', 'VOID']);
export const invoiceStatus = pgEnum('invoice_status', ['UNPAID', 'PAID']);

export const sites = pgTable('sites', {
  id: text('id').primaryKey().$defaultFn(createId),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  city: text('city').notNull(),
  address: text('address'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const users = pgTable('users', {
  id: text('id').primaryKey().$defaultFn(createId),
  name: text('name').notNull(),
  phone: text('phone').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull(),
  siteId: text('site_id').references(() => sites.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const owners = pgTable('owners', {
  id: text('id').primaryKey().$defaultFn(createId),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const vehicles = pgTable('vehicles', {
  id: text('id').primaryKey().$defaultFn(createId),
  plateNumber: text('plate_number').notNull().unique(),
  ownerId: text('owner_id').notNull().references(() => owners.id),
  visitCount: integer('visit_count').notNull().default(0),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// rules: { perHour, upTo6h, upTo12h, upTo24h, extraDay } — see services/tariffEngine.js
export const tariffSchemes = pgTable('tariff_schemes', {
  id: text('id').primaryKey().$defaultFn(createId),
  siteId: text('site_id').notNull().references(() => sites.id),
  name: text('name').notNull(),
  rules: jsonb('rules').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const transactions = pgTable(
  'transactions',
  {
    id: text('id').primaryKey().$defaultFn(createId),
    siteId: text('site_id').notNull().references(() => sites.id),
    vehicleId: text('vehicle_id').notNull().references(() => vehicles.id),
    tariffSchemeId: text('tariff_scheme_id').references(() => tariffSchemes.id),
    handledByUserId: text('handled_by_user_id').references(() => users.id),
    entryTime: timestamp('entry_time').notNull().defaultNow(),
    exitTime: timestamp('exit_time'),
    amount: integer('amount'),
    status: transactionStatus('status').notNull().default('OPEN'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => ({
    siteStatusIdx: index('transactions_site_status_idx').on(t.siteId, t.status),
    vehicleIdx: index('transactions_vehicle_idx').on(t.vehicleId),
  })
);

export const platformInvoices = pgTable(
  'platform_invoices',
  {
    id: text('id').primaryKey().$defaultFn(createId),
    siteId: text('site_id').notNull().references(() => sites.id),
    periodMonth: integer('period_month').notNull(),
    periodYear: integer('period_year').notNull(),
    transactionCount: integer('transaction_count').notNull(),
    amountDue: integer('amount_due').notNull(),
    status: invoiceStatus('status').notNull().default('UNPAID'),
    qrisPaymentRef: text('qris_payment_ref'),
    paidAt: timestamp('paid_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => ({
    sitePeriodUnique: uniqueIndex('platform_invoices_site_period_idx').on(
      t.siteId,
      t.periodMonth,
      t.periodYear
    ),
  })
);
