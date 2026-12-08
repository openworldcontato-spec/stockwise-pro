import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { resolvePremium } from './premium.js';

// Importação de produtos por planilha/PDF com IA: só Premium, extração feita no servidor.
// Recebe { file_url } de um arquivo enviado pelo próprio usuário (UploadFile).
const PRODUCT_SCHEMA = {
  type: 'object',
  properties: {
    products: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          sku: { type: 'string' }, name: { type: 'string' }, description: { type: 'string' },
          cost_price: { type: 'number' }, sell_price: { type: 'number' },
          stock_quantity: { type: 'number' }, reorder_level: { type: 'number' }, barcode: { type: 'string' },
        },
      },
    },
  },
};
const ALLOWED = ['sku', 'name', 'description', 'cost_price', 'sell_price', 'stock_quantity', 'reorder_level', 'barcode'];

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.id) return Response.json({ error: 'sign_in' }, { status: 401 });
    const premium = await resolvePremium(base44, user);
    if (!premium.isPremium) return Response.json({ error: 'premium_required' }, { status: 402 });

    const { file_url } = await req.json().catch(() => ({}));
    if (typeof file_url !== 'string' || !/^https:\/\//.test(file_url)) {
      return Response.json({ error: 'invalid_file' }, { status: 400 });
    }
    const result = await base44.asServiceRole.integrations.Core.ExtractDataFromUploadedFile({ file_url, json_schema: PRODUCT_SCHEMA });
    const raw = result?.status === 'success' ? (result.output?.products ?? result.output) : null;
    const rows = (Array.isArray(raw) ? raw : raw ? [raw] : [])
      .slice(0, 500)
      .map((row: any) => Object.fromEntries(ALLOWED.filter((k) => row?.[k] !== undefined && row?.[k] !== null).map((k) => [k, row[k]])))
      .filter((row: any) => typeof row.name === 'string' && row.name.trim())
      .map((row: any) => ({ sell_price: 0, stock_quantity: 0, status: 'active', ...row, name: String(row.name).trim().slice(0, 200) }));
    if (!rows.length) return Response.json({ error: 'nothing_found' }, { status: 422 });

    // Grava como o próprio usuário: a RLS garante que os produtos ficam na conta dele.
    await base44.entities.Product.bulkCreate(rows);
    return Response.json({ imported: rows.length });
  } catch (error) {
    console.error('importProducts error:', (error as Error)?.message);
    return Response.json({ error: 'unavailable' }, { status: 503 });
  }
});
