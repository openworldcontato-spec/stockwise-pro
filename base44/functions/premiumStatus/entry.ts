import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { FREE_LIMITS, resolvePremium } from './premium.js';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.id) return Response.json({ error: 'sign_in' }, { status: 401 });
    const premium = await resolvePremium(base44, user);
    return Response.json({ ...premium, limits: premium.isPremium ? null : FREE_LIMITS });
  } catch (error) {
    console.error('premiumStatus error:', (error as Error)?.message);
    return Response.json({ error: 'unavailable' }, { status: 503 });
  }
});
