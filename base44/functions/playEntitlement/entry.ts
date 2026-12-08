import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { JWT } from 'npm:google-auth-library@9.15.1';
import { decidePlayAccess, PACKAGE, PRODUCTS } from './policy.js';

// Verifica compras do Google Play no servidor e grava a entidade Subscription.
// Segredo exigido (só no servidor): STOCKWISE_PLAY_SERVICE_ACCOUNT_JSON.
let auth: JWT | undefined;
const sha256 = async (value: string) => Array.from(
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
  (b) => b.toString(16).padStart(2, '0'),
).join('');

function playAuth() {
  if (!auth) {
    const credentials = JSON.parse(Deno.env.get('STOCKWISE_PLAY_SERVICE_ACCOUNT_JSON') || '{}');
    if (!credentials.client_email || !credentials.private_key) throw new Error('Play validation not configured');
    auth = new JWT({
      email: credentials.client_email,
      key: credentials.private_key,
      scopes: ['https://www.googleapis.com/auth/androidpublisher'],
    });
  }
  return auth;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return Response.json({ status: 'unavailable' }, { status: 405 });
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.id) return Response.json({ status: 'sign_in' }, { status: 401 });

    const body = await req.json().catch(() => null);
    const account = await sha256(`${PACKAGE}:${user.id}`);
    if (body?.action === 'prepare') return Response.json({ status: 'ready', account });
    if (body?.action !== 'verify') return Response.json({ status: 'unavailable' }, { status: 400 });

    const kind = body.kind;
    const token = body.token;
    if (typeof kind !== 'string' || !Object.hasOwn(PRODUCTS, kind)
      || typeof token !== 'string' || !/^[A-Za-z0-9._~-]{16,2048}$/.test(token)) {
      return Response.json({ status: 'inactive' }, { status: 400 });
    }

    const access = await playAuth().getAccessToken();
    if (!access.token) throw new Error('Google access token unavailable');
    const resource = kind === 'monthly' ? 'subscriptionsv2' : 'productsv2';
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/purchases/${resource}/tokens/${encodeURIComponent(token)}`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${access.token}` },
      signal: AbortSignal.timeout(8000),
    });

    const purchaseId = await sha256(token);
    const subs = base44.asServiceRole.entities.Subscription;
    const existing = (await subs.filter({ provider_purchase_id: purchaseId })) || [];
    const nowIso = new Date().toISOString();

    let decision: any;
    if ([404, 410].includes(response.status)) decision = { status: 'inactive' };
    else if (!response.ok) throw new Error(`Google Play verification unavailable (${response.status})`);
    else decision = decidePlayAccess(kind, await response.json(), account);

    if (decision.status !== 'active') {
      for (const record of existing) {
        if (record.user_id === user.id && record.status === 'active') {
          await subs.update(record.id, { status: decision.status === 'pending' ? 'pending' : 'expired', last_verified_at: nowIso });
        }
      }
      return Response.json({ status: decision.status });
    }

    if (existing.some((record: any) => record.user_id !== user.id)) {
      return Response.json({ status: 'wrong_account' });
    }

    const payload = {
      user_id: user.id,
      user_email: user.email,
      provider: 'google_play',
      plan: decision.plan,
      status: 'active',
      current_period_end: decision.expiresAt ? new Date(decision.expiresAt).toISOString() : '',
      provider_purchase_id: purchaseId,
      last_verified_at: nowIso,
    };
    if (existing[0]) await subs.update(existing[0].id, payload);
    else await subs.create(payload);

    return Response.json({ status: 'active', plan: decision.plan, expiresAt: decision.expiresAt });
  } catch (error) {
    console.error('playEntitlement error:', (error as Error)?.message);
    return Response.json({ status: 'unavailable' }, { status: 503 });
  }
});
