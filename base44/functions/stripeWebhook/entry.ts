import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import Stripe from 'npm:stripe@14.21.0';

// Webhook do Stripe (site): grava/atualiza a entidade Subscription.
// Configurar no Stripe: endpoint = URL desta função; eventos checkout.session.completed,
// customer.subscription.updated, customer.subscription.deleted.
// Segredos: STRIPE_SECRET_KEY e STRIPE_WEBHOOK_SECRET.
const planOf = (sub: Stripe.Subscription) => (sub.items.data[0]?.price?.recurring?.interval === 'year' ? 'yearly' : 'monthly');
const statusOf = (s: string) => (['active', 'trialing', 'past_due'].includes(s) ? 'active' : s === 'incomplete' ? 'pending' : 'canceled');

Deno.serve(async (req) => {
  const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') || '');
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  const signature = req.headers.get('stripe-signature');
  if (!secret || !signature) return new Response('not configured', { status: 400 });

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), signature, secret);
  } catch {
    return new Response('invalid signature', { status: 400 });
  }

  try {
    const base44 = createClientFromRequest(req);
    const subs = base44.asServiceRole.entities.Subscription;

    let subscription: Stripe.Subscription | null = null;
    let userId = '';
    let userEmail = '';
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== 'subscription' || !session.subscription) return Response.json({ ignored: true });
      subscription = await stripe.subscriptions.retrieve(String(session.subscription));
      userId = session.metadata?.user_id || '';
      userEmail = session.metadata?.user_email || session.customer_email || '';
    } else if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      subscription = event.data.object as Stripe.Subscription;
      userId = subscription.metadata?.user_id || '';
      userEmail = subscription.metadata?.user_email || '';
    } else {
      return Response.json({ ignored: true });
    }

    const existing = (await subs.filter({ provider_purchase_id: subscription.id })) || [];
    userId = userId || existing[0]?.user_id || '';
    if (!userId) {
      console.error('stripeWebhook: assinatura sem user_id', subscription.id);
      return Response.json({ ok: false, reason: 'missing_user' });
    }

    const payload = {
      user_id: userId,
      user_email: userEmail || existing[0]?.user_email || '',
      provider: 'stripe',
      plan: planOf(subscription),
      status: event.type === 'customer.subscription.deleted' ? 'canceled' : statusOf(subscription.status),
      current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
      provider_purchase_id: subscription.id,
      last_verified_at: new Date().toISOString(),
    };
    if (existing[0]) await subs.update(existing[0].id, payload);
    else await subs.create(payload);
    return Response.json({ ok: true });
  } catch (error) {
    console.error('stripeWebhook error:', (error as Error)?.message);
    return new Response('error', { status: 500 });
  }
});
