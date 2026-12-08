import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { resolvePremium } from './premium.js';

// IA do StockWise só pelo servidor e só para Premium.
// action 'help'   → assistente de ajuda { question, locale }
// action 'report' → relatório inteligente das vendas e do estoque da própria conta { locale }
const languageOf = (locale: unknown) => locale === 'en-US' ? 'English' : locale === 'es-ES' ? 'español' : 'português do Brasil';
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.id) return Response.json({ error: 'sign_in' }, { status: 401 });

    const premium = await resolvePremium(base44, user);
    if (!premium.isPremium) return Response.json({ error: 'premium_required' }, { status: 402 });

    const body = await req.json().catch(() => ({}));
    const language = languageOf(body?.locale);

    if (body?.action === 'help') {
      const question = String(body.question || '').trim().slice(0, 1500);
      if (!question) return Response.json({ error: 'empty' }, { status: 400 });
      const answer = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `Você é o assistente de ajuda do app StockWise PRO (PDV, estoque, vendas, clientes e relatórios). Responda em ${language}, de forma objetiva e em passos curtos. Não invente funções que o app não tem.\n\nPergunta do usuário:\n${question}`,
        add_context_from_internet: false,
      });
      return Response.json({ answer: typeof answer === 'string' ? answer : String(answer?.response || '') });
    }

    if (body?.action === 'report') {
      const mine = { created_by_id: user.id };
      const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const [products, sales] = await Promise.all([
        base44.entities.Product.filter(mine, '-updated_date', 300),
        base44.entities.Sale.filter(mine, '-created_date', 300),
      ]);
      const realProducts = (products || []).filter((p: any) => !String(p.sku || '').startsWith('__STOCKWISE_') && !String(p.barcode || '').endsWith('_DO_NOT_SELL__'));
      const recentSales = (sales || []).filter((s: any) => Date.parse(s.created_date) >= since);
      const summary = {
        produtos: realProducts.length,
        estoque_baixo: realProducts
          .filter((p: any) => num(p.stock_quantity) <= num(p.reorder_level))
          .slice(0, 20)
          .map((p: any) => ({ nome: p.name, estoque: num(p.stock_quantity), minimo: num(p.reorder_level) })),
        margem_por_produto: realProducts.slice(0, 60).map((p: any) => ({
          nome: p.name, custo: num(p.cost_price), venda: num(p.sell_price), estoque: num(p.stock_quantity),
        })),
        vendas_30_dias: recentSales.length,
        faturamento_30_dias: recentSales.reduce((t: number, s: any) => t + num(s.total_amount ?? s.total), 0),
        ultimas_vendas: recentSales.slice(0, 40).map((s: any) => ({
          data: s.created_date, total: num(s.total_amount ?? s.total), pagamento: s.payment_method || '',
        })),
      };
      const report = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `Você é um consultor de varejo. Com base APENAS nos dados abaixo da loja do usuário, escreva em ${language} um relatório curto com: 1) resumo dos últimos 30 dias, 2) produtos com estoque baixo e o que repor, 3) produtos com margem ruim, 4) três ações práticas para vender mais. Use números dos dados; não invente dados que não estão aqui. Se houver poucos dados, diga isso.\n\nDADOS:\n${JSON.stringify(summary)}`,
        add_context_from_internet: false,
      });
      return Response.json({ report: typeof report === 'string' ? report : String(report?.response || '') });
    }

    return Response.json({ error: 'invalid_action' }, { status: 400 });
  } catch (error) {
    console.error('stockwiseAI error:', (error as Error)?.message);
    return Response.json({ error: 'unavailable' }, { status: 503 });
  }
});
