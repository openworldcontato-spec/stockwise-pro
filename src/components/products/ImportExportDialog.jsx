import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, Upload, FileText } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { isPremiumRequiredError, usePremium } from "@/lib/premium";

export default function ImportExportDialog({ open, onClose, products }) {
  const [importing, setImporting] = useState(false);
  const premium = usePremium();

  const handleExport = () => {
    const csvContent = [
      ['SKU', 'Nome', 'Descrição', 'Preço de custo', 'Preço de venda', 'Qtd. estoque', 'Nível de reposição', 'Código de barras'].join(','),
      ...products.map(p => [
        p.sku,
        `"${p.name}"`,
        `"${p.description || ''}"`,
        p.cost_price,
        p.sell_price,
        p.stock_quantity,
        p.reorder_level,
        p.barcode || ''
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `produtos_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!premium.isPremium) {
      alert('Importar planilha com IA é um recurso Premium. Veja os planos em Planos.');
      e.target.value = '';
      return;
    }

    setImporting(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      
      // Extração com IA e gravação no servidor (função importProducts, só Premium).
      const response = await base44.functions.invoke('importProducts', { file_url });
      const result = response?.data ?? response;
      if (result?.imported > 0) {
        alert(`${result.imported} produto(s) importado(s) com sucesso`);
        onClose();
        window.location.reload();
      } else {
        alert('Nenhum produto encontrado no arquivo. Confira o formato.');
      }
    } catch (error) {
      alert(isPremiumRequiredError(error)
        ? 'Importar planilha com IA é um recurso Premium.'
        : 'Erro ao importar produtos. Confira o formato do arquivo.');
    }
    setImporting(false);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="dark:bg-gray-900 dark:border-gray-800">
        <DialogHeader>
          <DialogTitle className="text-gray-900 dark:text-gray-100">Importar / Exportar produtos</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="p-4 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg hover:border-blue-500 dark:hover:border-blue-500 transition-colors">
            <FileText className="w-12 h-12 mx-auto mb-3 text-gray-400" />
            <h3 className="font-semibold text-center mb-2 text-gray-900 dark:text-gray-100">Exportar produtos</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 text-center mb-4">
              Baixe todos os produtos em CSV
            </p>
            <Button onClick={handleExport} variant="outline" className="w-full dark:border-gray-700">
              <Download className="w-4 h-4 mr-2" />
              Exportar para CSV
            </Button>
          </div>

          <div className="p-4 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-lg hover:border-blue-500 dark:hover:border-blue-500 transition-colors">
            <Upload className="w-12 h-12 mx-auto mb-3 text-gray-400" />
            <h3 className="font-semibold text-center mb-2 text-gray-900 dark:text-gray-100">Importar produtos</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 text-center mb-4">
              Envie um arquivo CSV para importar produtos
            </p>
            <label>
              <input
                type="file"
                accept=".csv"
                onChange={handleImport}
                className="hidden"
                disabled={importing}
              />
              <Button variant="outline" className="w-full dark:border-gray-700" disabled={importing}>
                <Upload className="w-4 h-4 mr-2" />
                {importing ? 'Importando...' : 'Importar de CSV'}
              </Button>
            </label>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}