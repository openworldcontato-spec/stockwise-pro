// Regras puras da verificação Google Play do StockWise PRO (testadas em policy.test.mjs).
export const PACKAGE = 'com.stockwisepro.app';
export const PRODUCTS = Object.freeze({ monthly: 'stockwise_pro_monthly', lifetime: 'stockwise_pro_lifetime' });
const VALID_SUBS = new Set(['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED']);

// body = resposta da Google Play Developer API (subscriptionsv2 ou productsv2).
// account = sha256(PACKAGE + ':' + user.id), enviado pelo app como obfuscatedAccountId na compra.
export function decidePlayAccess(kind, body, account, now = Date.now()) {
  if (!Object.hasOwn(PRODUCTS, kind) || !body || !account) return { status: 'inactive' };
  const linked = kind === 'monthly'
    ? body.externalAccountIdentifiers?.obfuscatedExternalAccountId
    : body.obfuscatedExternalAccountId;
  if (!linked) return { status: 'unlinked' };
  if (linked !== account) return { status: 'wrong_account' };

  if (kind === 'monthly') {
    const state = body.subscriptionState;
    if (state === 'SUBSCRIPTION_STATE_PENDING') return { status: 'pending' };
    const lines = Array.isArray(body.lineItems) ? body.lineItems : [];
    const expiry = Math.max(0, ...lines.filter((i) => i?.productId === PRODUCTS.monthly).map((i) => Date.parse(i.expiryTime) || 0));
    return VALID_SUBS.has(state) && expiry > now
      ? { status: 'active', plan: 'monthly', expiresAt: expiry }
      : { status: 'inactive' };
  }

  const state = body.purchaseStateContext?.purchaseState;
  if (state === 'PENDING') return { status: 'pending' };
  const lines = Array.isArray(body.productLineItem) ? body.productLineItem : [];
  return state === 'PURCHASED' && lines.some((i) => i?.productId === PRODUCTS.lifetime)
    ? { status: 'active', plan: 'lifetime', expiresAt: null }
    : { status: 'inactive' };
}
