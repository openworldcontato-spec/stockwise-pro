import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

// Premium vem SÓ do servidor (função premiumStatus → entidade Subscription).
// Vale para quem pagou no site (Stripe) ou no Google Play: é a mesma conta.
export const PREMIUM_UPDATED_EVENT = "stockwise:premium-updated";
export const FREE_LIMITS = Object.freeze({ products: 50, monthlySales: 30 });

const EMPTY = { isPremium: false, plan: null, source: null, expiresAt: null, limits: FREE_LIMITS, loaded: false };
let current = EMPTY;
let inflight = null;

const unwrap = (result) => result?.data ?? result;

export const getPremiumSnapshot = () => current;

export async function refreshPremiumStatus() {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const data = unwrap(await base44.functions.invoke("premiumStatus", {}));
      current = {
        isPremium: data?.isPremium === true,
        plan: data?.plan || null,
        source: data?.source || null,
        expiresAt: data?.expiresAt || null,
        limits: data?.isPremium ? null : (data?.limits || FREE_LIMITS),
        loaded: true,
      };
    } catch (error) {
      console.warn("premiumStatus indisponível:", error?.message || error);
      current = { ...current, loaded: true };
    } finally {
      inflight = null;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(PREMIUM_UPDATED_EVENT, { detail: current }));
    }
    return current;
  })();
  return inflight;
}

export function resetPremiumStatus() {
  current = EMPTY;
}

export function usePremium() {
  const [state, setState] = useState(current);
  useEffect(() => {
    const onUpdate = (event) => setState(event.detail || getPremiumSnapshot());
    window.addEventListener(PREMIUM_UPDATED_EVENT, onUpdate);
    if (!current.loaded) refreshPremiumStatus();
    else setState(current);
    return () => window.removeEventListener(PREMIUM_UPDATED_EVENT, onUpdate);
  }, []);
  return state;
}

// Erros das funções premium do servidor (402 = precisa de Premium).
export const isPremiumRequiredError = (error) =>
  error?.status === 402 || error?.response?.status === 402 || /premium_required/.test(String(error?.data?.error || error?.message || ""));

export const startOfCurrentMonth = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
};

// Texto curto em pt-BR / en-US / es-ES sem depender das chaves do i18n.
export const pick = (locale, pt, en, es) => (locale === "en-US" ? en : locale === "es-ES" ? es : pt);
