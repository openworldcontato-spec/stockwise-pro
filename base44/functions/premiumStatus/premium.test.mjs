import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePremium } from './premium.js';

const fake = (rows) => {
  const updates = [];
  return { updates, asServiceRole: { entities: { Subscription: {
    filter: async () => rows,
    update: async (id, data) => { updates.push([id, data]); },
  } } } };
};
const now = Date.parse('2026-12-08T12:00:00Z');

test('admin é Premium sem assinatura', async () => {
  assert.equal((await resolvePremium(fake([]), { id: 'u', role: 'admin' }, now)).isPremium, true);
});
test('sem assinatura não é Premium', async () => {
  assert.equal((await resolvePremium(fake([]), { id: 'u', role: 'user' }, now)).isPremium, false);
});
test('assinatura vencida é marcada como expirada e não libera', async () => {
  const db = fake([{ id: 's1', status: 'active', plan: 'monthly', provider: 'google_play', current_period_end: '2026-12-01T00:00:00Z' }]);
  assert.equal((await resolvePremium(db, { id: 'u' }, now)).isPremium, false);
  assert.deepEqual(db.updates, [['s1', { status: 'expired' }]]);
});
test('vitalício vence a mensal', async () => {
  const r = await resolvePremium(fake([
    { id: 'a', status: 'active', plan: 'monthly', provider: 'stripe', current_period_end: '2027-01-01T00:00:00Z' },
    { id: 'b', status: 'active', plan: 'lifetime', provider: 'google_play', current_period_end: '' },
    { id: 'c', status: 'canceled', plan: 'yearly', provider: 'stripe', current_period_end: '2028-01-01T00:00:00Z' },
  ]), { id: 'u' }, now);
  assert.deepEqual([r.isPremium, r.plan, r.expiresAt], [true, 'lifetime', null]);
});
