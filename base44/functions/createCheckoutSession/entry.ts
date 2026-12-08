import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import Stripe from 'npm:stripe@14.21.0';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);

    if (!user) {
      return Response.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const { priceId } = await req.json();

    if (typeof priceId !== 'string' || !/^price_[A-Za-z0-9]+$/.test(priceId)) {
      return Response.json({ error: 'priceId é obrigatório' }, { status: 400 });
    }

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY'));

    // Só aceita preços ativos e recorrentes da própria conta Stripe.
    const price = await stripe.prices.retrieve(priceId);
    if (!price.active || !price.recurring) {
      return Response.json({ error: 'Plano indisponível' }, { status: 400 });
    }

    const origin = req.headers.get('origin') || '';
    const metadata = {
      base44_app_id: Deno.env.get('BASE44_APP_ID') || '',
      user_id: user.id,
      user_email: user.email,
    };

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'subscription',
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: user.email,
      success_url: `${origin}/Settings?success=true`,
      cancel_url: `${origin}/Pricing`,
      metadata,
      subscription_data: { metadata },
    });

    console.log(`Checkout session criada: ${session.id}`);
    return Response.json({ url: session.url });
  } catch (error) {
    console.error('Erro ao criar checkout session:', error.message);
    return Response.json({ error: 'Não foi possível abrir o pagamento agora.' }, { status: 500 });
  }
});
