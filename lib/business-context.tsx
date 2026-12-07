"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {useWorkspace} from "@/lib/use-workspace";

const BusinessCurrencyContext = createContext("ZAR");
const SetBusinessCurrencyContext = createContext<(currency: string) => void>(() => {});
type BusinessTaxSettings = { rate: number; label: string };
const BusinessTaxContext = createContext<BusinessTaxSettings>({ rate: 0, label: "VAT" });
const SetBusinessTaxContext = createContext<(settings: BusinessTaxSettings) => void>(() => {});
const BusinessRoleContext = createContext("loading");

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const {workspace,error}=useWorkspace();
  const [currency, setCurrency] = useState("ZAR");
  const [taxSettings, setTaxSettings] = useState<BusinessTaxSettings>({ rate: 0, label: "VAT" });
  const [role, setRole] = useState("loading");

  useEffect(()=>{if(workspace){setRole(workspace.role);setCurrency(workspace.currency);setTaxSettings({rate:workspace.taxRate,label:workspace.taxLabel})}else if(error)setRole("employee")},[workspace,error]);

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
