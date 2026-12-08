import test from 'node:test';
import assert from 'node:assert/strict';
import { decidePlayAccess, PRODUCTS } from './policy.js';

const now = Date.parse('2026-12-08T12:00:00Z');
const acct = 'abc';
const sub = (state, expiry, linked = acct, productId = PRODUCTS.monthly) => ({
  subscriptionState: state,
  externalAccountIdentifiers: linked ? { obfuscatedExternalAccountId: linked } : undefined,
  lineItems: [{ productId, expiryTime: expiry }],
});
const life = (state, linked = acct, productId = PRODUCTS.lifetime) => ({
  obfuscatedExternalAccountId: linked,
  purchaseStateContext: { purchaseState: state },
  productLineItem: [{ productId }],
});

test('mensal ativo e vinculado libera', () => {
  assert.deepEqual(decidePlayAccess('monthly', sub('SUBSCRIPTION_STATE_ACTIVE', '2027-01-08T00:00:00Z'), acct, now),
    { status: 'active', plan: 'monthly', expiresAt: Date.parse('2027-01-08T00:00:00Z') });
});
test('mensal cancelado mas dentro do período libera; vencido não', () => {
  assert.equal(decidePlayAccess('monthly', sub('SUBSCRIPTION_STATE_CANCELED', '2026-12-20T00:00:00Z'), acct, now).status, 'active');
  assert.equal(decidePlayAccess('monthly', sub('SUBSCRIPTION_STATE_CANCELED', '2026-12-01T00:00:00Z'), acct, now).status, 'inactive');
});
test('mensal expirado, suspenso ou pendente não libera', () => {
  assert.equal(decidePlayAccess('monthly', sub('SUBSCRIPTION_STATE_EXPIRED', '2027-01-08T00:00:00Z'), acct, now).status, 'inactive');
  assert.equal(decidePlayAccess('monthly', sub('SUBSCRIPTION_STATE_ON_HOLD', '2027-01-08T00:00:00Z'), acct, now).status, 'inactive');
  assert.equal(decidePlayAccess('monthly', sub('SUBSCRIPTION_STATE_PENDING', '2027-01-08T00:00:00Z'), acct, now).status, 'pending');
});
test('compra de outra conta ou sem vínculo é recusada', () => {
  assert.equal(decidePlayAccess('monthly', sub('SUBSCRIPTION_STATE_ACTIVE', '2027-01-08T00:00:00Z', 'outra'), acct, now).status, 'wrong_account');
  assert.equal(decidePlayAccess('monthly', sub('SUBSCRIPTION_STATE_ACTIVE', '2027-01-08T00:00:00Z', null), acct, now).status, 'unlinked');
  assert.equal(decidePlayAccess('lifetime', life('PURCHASED', 'outra'), acct, now).status, 'wrong_account');
});
test('produto errado não libera', () => {
  assert.equal(decidePlayAccess('monthly', sub('SUBSCRIPTION_STATE_ACTIVE', '2027-01-08T00:00:00Z', acct, 'outro_produto'), acct, now).status, 'inactive');
  assert.equal(decidePlayAccess('lifetime', life('PURCHASED', acct, 'outro_produto'), acct, now).status, 'inactive');
  assert.equal(decidePlayAccess('anual', life('PURCHASED'), acct, now).status, 'inactive');
});
test('vitalício comprado libera; pendente e cancelado não', () => {
  assert.deepEqual(decidePlayAccess('lifetime', life('PURCHASED'), acct, now), { status: 'active', plan: 'lifetime', expiresAt: null });
  assert.equal(decidePlayAccess('lifetime', life('PENDING'), acct, now).status, 'pending');
  assert.equal(decidePlayAccess('lifetime', life('CANCELLED'), acct, now).status, 'inactive');
});
