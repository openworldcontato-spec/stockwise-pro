// Fonte única do Premium do StockWise: entidade Subscription (só o servidor grava) ou papel admin.
// Este arquivo é copiado igual em premiumStatus, stockwiseAI e importProducts.
export const FREE_LIMITS = Object.freeze({ products: 50, monthlySales: 30 });

export async function resolvePremium(base44, user, now = Date.now()) {
  if (user?.role === 'admin') return { isPremium: true, plan: 'lifetime', source: 'admin', expiresAt: null };
  const subs = await base44.asServiceRole.entities.Subscription.filter({ user_id: user.id });
  let best = null;
  for (const sub of subs || []) {
    if (sub.status !== 'active') continue;
    const end = sub.current_period_end ? Date.parse(sub.current_period_end) : null;
    if (end !== null && !(end > now)) {
      await base44.asServiceRole.entities.Subscription.update(sub.id, { status: 'expired' }).catch(() => {});
      continue;
    }
    if (!best || end === null || (best.end !== null && end > best.end)) best = { sub, end };
  }
  if (!best) return { isPremium: false, plan: null, source: null, expiresAt: null };
  return { isPremium: true, plan: best.sub.plan, source: best.sub.provider, expiresAt: best.end };
}
