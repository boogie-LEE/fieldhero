"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const BusinessCurrencyContext = createContext("ZAR");
const SetBusinessCurrencyContext = createContext<(currency: string) => void>(() => {});

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [currency, setCurrency] = useState("ZAR");

  useEffect(() => {
    let active = true;

    async function loadCurrency() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;

      const { data: membership } = await supabase
        .from("business_members")
        .select("business_id")
        .eq("user_id", auth.user.id)
        .limit(1)
        .maybeSingle();

      if (!membership?.business_id) return;

      const { data: business } = await supabase
        .from("businesses")
        .select("currency_code")
        .eq("id", membership.business_id)
        .maybeSingle();

      const code = business?.currency_code;
      if (active && code && /^[A-Z]{3}$/.test(code)) setCurrency(code);
    }

    loadCurrency();
    return () => {
      active = false;
    };
  }, [supabase]);

  return (
    <BusinessCurrencyContext.Provider value={currency}>
      <SetBusinessCurrencyContext.Provider value={setCurrency}>
        {children}
      </SetBusinessCurrencyContext.Provider>
    </BusinessCurrencyContext.Provider>
  );
}

export function useBusinessCurrency() {
  return useContext(BusinessCurrencyContext);
}

export function useSetBusinessCurrency() {
  return useContext(SetBusinessCurrencyContext);
}
