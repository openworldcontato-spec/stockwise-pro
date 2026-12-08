import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Send, Bot, User, Sparkles, MessageCircle, Package, ShoppingCart, BarChart, HelpCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import ReactMarkdown from 'react-markdown';
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { isPremiumRequiredError, usePremium } from "@/lib/premium";

const quickSuggestions = [
  { label: "Como adicionar um produto?", icon: Package, category: "products" },
  { label: "Processar uma venda", icon: ShoppingCart, category: "pos" },
  { label: "Ver relatórios de vendas", icon: BarChart, category: "analytics" },
  { label: "Gerenciar alertas de estoque baixo", icon: Package, category: "inventory" },
  { label: "Reembolsar uma transação", icon: ShoppingCart, category: "sales" },
  { label: "Exportar dados para CSV", icon: BarChart, category: "data" },
];

const PREMIUM_ONLY = "O assistente com IA é um recurso **Premium**. Assine em **Planos** para liberar respostas da IA, relatório inteligente e importação de planilhas.";

export default function Help() {
  const premium = usePremium();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);
  const conversation = premium.loaded;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // IA pelo servidor (função stockwiseAI), só para Premium. O agente antigo chamado direto do site foi removido.
  const sendMessage = async (text) => {
    const clean = text.trim();
    if (!clean || sending) return;
    setInput('');
    setMessages((current) => [...current, { role: 'user', content: clean }]);
    if (!premium.isPremium) {
      setMessages((current) => [...current, { role: 'assistant', content: PREMIUM_ONLY }]);
      return;
    }
    setSending(true);
    try {
      const response = await base44.functions.invoke('stockwiseAI', { action: 'help', question: clean, locale: 'pt-BR' });
      const answer = (response?.data ?? response)?.answer;
      setMessages((current) => [...current, { role: 'assistant', content: answer || 'Não consegui responder agora. Tente de novo.' }]);
    } catch (error) {
      setMessages((current) => [...current, { role: 'assistant', content: isPremiumRequiredError(error) ? PREMIUM_ONLY : 'Não consegui responder agora. Verifique sua conexão e tente de novo.' }]);
    } finally {
      setSending(false);
    }
  };

  const handleQuickSuggestion = (suggestion) => {
    sendMessage(suggestion.label);
  };

  return (
    <div className="p-4 md:p-8 min-h-[calc(100vh-5rem)] space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-2">Ajuda e suporte</h1>
        <p className="text-gray-600 dark:text-gray-400">
          Receba ajuda instantânea do assistente de IA
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        {/* Quick Suggestions */}
        <Card className="border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
          <CardHeader className="border-b border-gray-200 dark:border-gray-800">
            <CardTitle className="flex items-center gap-2 text-gray-900 dark:text-gray-100">
              <Sparkles className="w-5 h-5" />
              Ajuda rápida
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <div className="space-y-3">
              {quickSuggestions.map((suggestion, idx) => {
                const Icon = suggestion.icon;
                return (
                  <button
                    key={idx}
                    onClick={() => handleQuickSuggestion(suggestion)}
                    disabled={sending}
                    className="w-full p-4 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-all text-left group disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                        {suggestion.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 p-4 rounded-xl bg-gradient-to-br from-purple-50 to-pink-50 dark:from-purple-900/20 dark:to-pink-900/20 border border-purple-200 dark:border-purple-800">
              <div className="flex items-start gap-3">
                <HelpCircle className="w-5 h-5 text-purple-600 dark:text-purple-400 mt-0.5" />
                <div>
                  <h4 className="font-semibold text-gray-900 dark:text-gray-100 mb-1">Precisa de mais ajuda?</h4>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    Digite sua pergunta no chat ou explore a seção de tutoriais
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Chat Section */}
        <Card className="lg:col-span-2 flex flex-col min-h-[620px] border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900">
          <CardHeader className="border-b border-gray-200 dark:border-gray-800">
            <CardTitle className="flex items-center gap-2 text-gray-900 dark:text-gray-100">
              <Bot className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              Assistente de IA
              <Badge variant="outline" className="ml-auto bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">
                {premium.isPremium ? 'Premium' : <Link to={createPageUrl("Pricing")}>Liberar com Premium</Link>}
              </Badge>
            </CardTitle>
          </CardHeader>

          <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
            {/* Messages */}
            <div className="flex-1 max-h-[520px] overflow-y-auto p-6 space-y-4">
              {messages.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 mx-auto mb-4 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center">
                    <MessageCircle className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-2">
                    Bem-vindo à Central de Ajuda
                  </h3>
                  <p className="text-gray-600 dark:text-gray-400 max-w-md mx-auto">
                    Pergunte qualquer coisa sobre estoque, vendas ou uso dos recursos do sistema
                  </p>
                </div>
              ) : (
                messages.map((message, idx) => (
                  <div
                    key={idx}
                    className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {message.role === 'assistant' && (
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0">
                        <Bot className="w-5 h-5 text-white" />
                      </div>
                    )}
                    <div
                      className={`max-w-[70%] p-4 rounded-2xl ${
                        message.role === 'user'
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                      }`}
                    >
                      {message.role === 'user' ? (
                        <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                      ) : (
                        <ReactMarkdown className="text-sm prose prose-sm dark:prose-invert max-w-none">
                          {message.content}
                        </ReactMarkdown>
                      )}
                    </div>
                    {message.role === 'user' && (
                      <div className="w-8 h-8 rounded-full bg-gray-300 dark:bg-gray-700 flex items-center justify-center flex-shrink-0">
                        <User className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                      </div>
                    )}
                  </div>
                ))
              )}
              {sending && (
                <div className="flex gap-3 justify-start">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0">
                    <Bot className="w-5 h-5 text-white" />
                  </div>
                  <div className="bg-gray-100 dark:bg-gray-800 p-4 rounded-2xl">
                    <div className="flex gap-1">
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="p-4 border-t border-gray-200 dark:border-gray-800">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input);
                }}
                className="flex gap-3"
              >
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Digite sua pergunta..."
                  disabled={sending || !conversation}
                  className="flex-1 dark:bg-gray-800 dark:border-gray-700"
                />
                <Button
                  type="submit"
                  disabled={sending || !input.trim() || !conversation}
                  className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}