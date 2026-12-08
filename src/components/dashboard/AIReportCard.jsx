import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Crown, FileText, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { createPageUrl } from "@/utils";

import { isPremiumRequiredError, pick, usePremium } from "@/lib/premium";

// Relatório inteligente das vendas e do estoque, gerado no servidor (função stockwiseAI). Só Premium.
export default function AIReportCard() {
  const locale = "pt-BR";
  const premium = usePremium();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState("");
  const [error, setError] = useState("");

  const generate = async () => {
    if (!premium.isPremium) {
      navigate(createPageUrl("Pricing"));
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await base44.functions.invoke("stockwiseAI", { action: "report", locale });
      const data = response?.data ?? response;
      if (!data?.report) throw new Error("empty");
      setReport(data.report);
    } catch (err) {
      setError(isPremiumRequiredError(err)
        ? pick(locale, "Relatório com IA é um recurso Premium.", "The AI report is a Premium feature.", "El informe con IA es una función Premium.")
        : pick(locale, "Não foi possível gerar o relatório agora. Tente de novo.", "Could not generate the report now. Try again.", "No se pudo generar el informe ahora. Inténtalo de nuevo."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="dark:bg-gray-900 dark:border-gray-800">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-gray-100">
          <FileText className="w-5 h-5 text-purple-600" />
          {pick(locale, "Relatório com IA", "AI report", "Informe con IA")}
          {!premium.isPremium ? <Crown className="w-4 h-4 text-amber-500 ml-auto" /> : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {report ? (
          <div className="prose prose-sm max-w-none dark:prose-invert text-gray-700 dark:text-gray-300">
            <ReactMarkdown>{report}</ReactMarkdown>
          </div>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {pick(locale,
              "Análise dos últimos 30 dias: vendas, estoque para repor, margens e ações para vender mais.",
              "Last 30 days analysis: sales, stock to reorder, margins and actions to sell more.",
              "Análisis de los últimos 30 días: ventas, stock a reponer, márgenes y acciones para vender más.")}
          </p>
        )}
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        <Button onClick={generate} disabled={loading} className="w-full bg-purple-600 hover:bg-purple-700 text-white gap-2">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          {premium.isPremium
            ? (report ? pick(locale, "Gerar de novo", "Generate again", "Generar de nuevo") : pick(locale, "Gerar relatório", "Generate report", "Generar informe"))
            : pick(locale, "Liberar com Premium", "Unlock with Premium", "Desbloquear con Premium")}
        </Button>
      </CardContent>
    </Card>
  );
}
