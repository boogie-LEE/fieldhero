"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const BusinessCurrencyContext = createContext("ZAR");
const SetBusinessCurrencyContext = createContext<(currency: string) => void>(() => {});
type BusinessTaxSettings = { rate: number; label: string };
const BusinessTaxContext = createContext<BusinessTaxSettings>({ rate: 0, label: "VAT" });
const SetBusinessTaxContext = createContext<(settings: BusinessTaxSettings) => void>(() => {});
const BusinessRoleContext = createContext("loading");

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [currency, setCurrency] = useState("ZAR");
  const [taxSettings, setTaxSettings] = useState<BusinessTaxSettings>({ rate: 0, label: "VAT" });
  const [role, setRole] = useState("loading");

  useEffect(() => {
    let active = true;

    async function loadCurrency() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        if (active) setRole("employee");
        return;
      }

      const { data: membership } = await supabase
        .from("business_members")
        .select("business_id, role")
        .eq("user_id", auth.user.id)
        .order("created_at").order("business_id")
        .limit(1)
        .maybeSingle();

      if (!membership?.business_id) {
        if (active) setRole("employee");
        return;
      }
      if (active) setRole(membership.role || "employee");

      const { data: business } = await supabase
        .from("businesses")
        .select("currency_code, tax_rate, tax_label")
        .eq("id", membership.business_id)
        .maybeSingle();

      const code = business?.currency_code;
      if (active && code && /^[A-Z]{3}$/.test(code)) setCurrency(code);
      if (active) setTaxSettings({
        rate: Math.min(100, Math.max(0, Number(business?.tax_rate || 0))),
        label: business?.tax_label || "VAT",
      });
    }

    loadCurrency();
    return () => {
      active = false;
    };
  }, [supabase]);

  return (
    <BusinessRoleContext.Provider value={role}>
    <BusinessCurrencyContext.Provider value={currency}>
      <SetBusinessCurrencyContext.Provider value={setCurrency}>
        <BusinessTaxContext.Provider value={taxSettings}>
          <SetBusinessTaxContext.Provider value={setTaxSettings}>
            {children}
          </SetBusinessTaxContext.Provider>
        </BusinessTaxContext.Provider>
      </SetBusinessCurrencyContext.Provider>
    </BusinessCurrencyContext.Provider>
    </BusinessRoleContext.Provider>
  );
}

export function useBusinessCurrency() {
  return useContext(BusinessCurrencyContext);
}

export function useSetBusinessCurrency() {
  return useContext(SetBusinessCurrencyContext);
}

export function useBusinessTax() {
  return useContext(BusinessTaxContext);
}

export function useSetBusinessTax() {
  return useContext(SetBusinessTaxContext);
}

export function useBusinessRole() {
  return useContext(BusinessRoleContext);
}
