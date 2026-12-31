import {packedCount} from "@/lib/pack-stock";
export type Product={
 id:string;label:string;sku:string;branch:string;sealed:number;loose:number;size:number;rev:number;value:number;
 meta:{price:number;packPrice:number;unit:string;pack:string;barcode:string;brand:string;category:string;variant:string;low:number;supplier:string;expiry:string}
};
export type Line={item:string;rev:number;packs:number;singles:number;cost?:number;target?:string};
export type RecordLine=Line&{units:number;balance:number;valueChange:number;gross:number;label:string;branch:string;opened:number;destination?:string};
export type Result={lines?:RecordLine[];total:number;tax:number;cost:number;discount:number;cash:number;card:number;eft:number;
 difference:number;expected:number;minutes:number;wages:number;commission:number;estimate:number;guest:string;code:string;paid:number};
export type Entry={id:string;kind:string;actor:string;seq:number;happened:string;staff?:string;emp?:string;event?:string;title?:string;
 request:{bundle?:string;note?:string;ref?:string;start:string;end:string;name:string;type:string;amount:number;terms:string;fee:number;code:string;
   label:string;scope:string;days:number;drop:number;due:number;variance:number;commission:number};result:Result};
export type Choice={id:string;name:string;date?:string;rate?:number};
export type Snapshot={role:"owner"|"contractor"|"cashier"|"stock";products:Product[];entries:Entry[];events:Choice[];employees:Choice[];
 links:{id:string;state:string;scope:string;expires:string}[];expenses:number;due:number;title?:string;fee:number;terms?:string;date?:string;time?:string;expires:string;staff?:string};
export type Command={kind:string;[key:string]:unknown};
export type Submit=(action:Command)=>Promise<boolean>;
export type DeskProps={data:Snapshot;send:Submit;industry:string;event:string;emp:string};
export const rand=(cents:number)=>new Intl.NumberFormat("en-ZA",{style:"currency",currency:"ZAR"}).format(cents/100);
export const time=(iso:string)=>new Date(iso).toLocaleString("en-ZA",{timeZone:"Africa/Johannesburg",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
export const qty=(i:Product)=>i.sealed*i.size+i.loose;
export const count=(i:Product,n:number,tr:(s:string)=>string)=>{const c=packedCount(n,i.size);return i.size>1?(c.negative?"−(":"")+c.packs+" × "+i.meta.pack+" + "+c.loose+tr(" loose")+(c.negative?")":""):n+" × "+i.meta.unit};
export const sum=<T,>(rows:T[],pick:(e:T)=>number)=>rows.reduce((total,e)=>total+(pick(e)||0),0);
export const title=(k:string)=>({buy:"Purchase",sale:"Sale",withdraw:"Stock used",waste:"Loss",count:"Stocktake",cashup:"Cash-up",clockIn:"Clock in",clockOut:"Clock out",invite:"Contract",staff:"Staff link",admit:"Check-in"}[k]||k.charAt(0).toUpperCase()+k.slice(1));
export function cents(v:string){
 const x=v.trim().replace(",",".")||"0";
 if(!/^\d{1,8}(\.\d{0,2})?$/.test(x))throw Error("Enter a rand amount with up to two decimal places.");
 const [units,part=""]=x.split(".");
 return Number(units)*100+Number(part.padEnd(2,"0"));
}
export function formValues(form:HTMLFormElement){return Object.fromEntries(new FormData(form).entries()) as Record<string,string>}
export function totals(rows:Entry[],extra=0){
 const sales=rows.filter(e=>["sale","refund"].includes(e.kind));
 const approved=new Set(rows.filter(e=>e.kind==="approve").map(e=>e.request.ref));
 const net=sum(sales,e=>e.result.total-e.result.tax), tax=sum(sales,e=>e.result.tax);
 const tickets=sum(rows.filter(e=>e.kind==="ticket"),e=>e.result.total);
 const cogs=sum(sales,e=>e.result.cost);
 const used=sum(rows.filter(e=>["withdraw","waste","count"].includes(e.kind)),e=>e.result.cost);
 const wages=sum(rows.filter(e=>e.kind==="clockOut"&&approved.has(e.id)),e=>e.result.wages+e.result.commission);
 const expenses=sum(rows.filter(e=>e.kind==="expense"),e=>e.request.amount)+extra;
 const fees=sum(rows.filter(e=>e.kind==="accept"),e=>rows.find(i=>i.id===e.actor)?.request.fee||0);
 return {net,tax,tickets,cogs,used,wages,expenses,fees,profit:net+tickets-cogs-used-wages-expenses-fees,
  cash:sum(sales,e=>e.result.cash),card:sum(sales,e=>e.result.card),eft:sum(sales,e=>e.result.eft)};
}
export function exportRegister(rows:Entry[]){
 const protect=(value:unknown)=>{
  let s=String(value??"");
  if(typeof value==="string"&&/^[\s]*[=+@-]/.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
 };
 const zar=(c?:number)=>typeof c==="number"?(c/100).toFixed(2):"";
 const lines=[["Operation","UTC","Type","Actor","Staff","Event","Note","Total incl. tax ZAR","VAT component","Net sales excl. tax","Bundle","COGS","Usage / variance","Stock purchased","Cash","Card","EFT","Expense","Approved pay","Contract fee","Contract payment","Cash variance","Stock movement"]];
 for(const e of rows){
  const r=e.result,ref=rows.find(i=>i.id===e.request.ref);
  lines.push([e.id,e.happened,e.kind,e.actor,e.staff||"",e.title||"",e.request.note||"",zar(r.total),zar(r.tax),["sale","refund"].includes(e.kind)?zar(r.total-r.tax):"",e.request.bundle||ref?.request.bundle||"",
   ["sale","refund"].includes(e.kind)?zar(r.cost):"",["withdraw","waste","count"].includes(e.kind)?zar(r.cost):"",e.kind==="buy"?zar(-r.cost):"",
   zar(r.cash),zar(r.card),zar(r.eft),e.kind==="expense"?zar(e.request.amount):"",e.kind==="approve"&&ref?.kind==="clockOut"?zar(ref.result.wages+ref.result.commission):"",
   e.kind==="accept"?zar(rows.find(i=>i.id===e.actor)?.request.fee):"",zar(r.paid),zar(r.difference),
   r.lines?.map(l=>l.label+" · "+l.branch+" "+l.units+" → "+l.balance).join(" | ")||""]);
 }
 const a=document.createElement("a");
 a.href=URL.createObjectURL(new Blob(["\ufeff"+lines.map(l=>l.map(protect).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
 a.download="FieldHero-beta-register.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
