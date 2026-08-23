import { randomUUID } from 'node:crypto';

// Central place to generate primary key IDs, so the strategy can change
// (e.g. to a shorter cuid-style id) without touching every schema field.
export function createId() {
  return randomUUID();
}
