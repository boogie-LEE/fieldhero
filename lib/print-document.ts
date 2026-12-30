import {safeCompanyLogo} from "@/lib/company-logo";
import type { LineItem } from "@/lib/types";
import { documentAmounts, validAmount } from "@/lib/record-amounts";
import { money } from "@/lib/utils";
export function printDocument(input: { title: string; reference: string; customer: string; business: string; currency: string; items: LineItem[]; subtotal: number; tax: number; total: number; paid?: number; notes?: string; contact?: string; address?: string; bankDetails?: string; dueDate?: string; logo?: string }, existingWindow?: Window | null) {
  const popup = existingWindow ?? window.open("", "_blank", "width=850,height=900");
  if (!popup) return false;
  const d = popup.document;
  popup.opener = null;
  d.body.replaceChildren();
  d.title = input.title + " " + input.reference;
  const style = d.createElement("style");
  style.textContent = "body{overflow-wrap:anywhere;font:15px Arial,sans-serif;color:#172033;padding:32px;max-width:800px;margin:auto}h1{color:#235cc4}tr{break-inside:avoid}table{width:100%;border-collapse:collapse;margin:24px 0}td,th{padding:12px 8px;border-bottom:1px solid #ddd;text-align:left}p{white-space:pre-wrap}@media print{button{display:none}body{padding:0}}";
  d.head.append(style);
  const add = (tag:string,value:string) => { const e=d.createElement(tag); e.textContent=value; d.body.append(e); };
  const logo=safeCompanyLogo(input.logo);if(logo){const img=d.createElement("img");img.src=logo;img.alt="Company logo";img.style.maxWidth="160px";img.style.maxHeight="85px";d.body.append(img);}
  add("h1",input.business); if(input.contact)add("p",input.contact); if(input.address)add("p",input.address); add("h2",input.title+" "+input.reference); add("p","Bill to: "+input.customer); if(input.dueDate)add("p","Due / valid until: "+input.dueDate);
  const table=d.createElement("table");
  const row=(values:string[],header=false)=>{const tr=table.insertRow(); for(const v of values){const cell=d.createElement(header?"th":"td");cell.textContent=v;tr.append(cell);}};
  row(["Description","Quantity","Rate","Amount"],true);
  const items = input.items || [];
  const {amounts, adjustment} = documentAmounts(items, input.subtotal);
  items.forEach((item, index) => {
    const rate = Number(item.rate);
    const label = Number.isFinite(rate) && rate >= 0 && !validAmount(rate) ? input.currency + " " + rate : money(rate, input.currency);
    row([item.description, String(item.qty), label, money(amounts[index], input.currency)]);
  });
  if (adjustment) row(["Rounding", "", "", money(adjustment, input.currency)]);
  d.body.append(table);
  add("p","Subtotal: "+money(input.subtotal,input.currency));add("p","Tax: "+money(input.tax,input.currency));add("h2","Total: "+money(input.total,input.currency));
  if(input.paid!==undefined){add("p","Paid: "+money(input.paid,input.currency));add("p","Balance: "+money(Math.max(0,input.total-input.paid),input.currency));}
  if(input.notes)add("p",input.notes);
  if(input.bankDetails){add("h3","Payment details");add("p",input.bankDetails);add("p","Payment reference: "+input.reference);}
  const button=d.createElement("button");button.textContent="Print / Save as PDF";button.onclick=()=>popup.print();d.body.append(button);
  popup.focus();return true;
}
