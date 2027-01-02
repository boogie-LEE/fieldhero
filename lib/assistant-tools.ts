export type QuoteLine={description:string;qty:string;rate:string};
export type Language="en"|"af"|"zu";
function scaled(value:string,places:number,maxDigits:number):bigint{
 if(!new RegExp("^[0-9]{1,"+maxDigits+"}(\\.[0-9]{1,"+places+"})?$").test(value))throw Error("Enter a valid non-negative decimal number.");
 const [whole,fraction=""]=value.split(".");return BigInt(whole)*BigInt(10**places)+BigInt(fraction.padEnd(places,"0"));
}
const rounded=(n:bigint,d:bigint)=>(n+d/2n)/d;
export function calculateQuote(lines:QuoteLine[],taxRate:string){
 if(!lines.length||lines.length>50)throw Error("Add 1–50 items.");
 const rate=scaled(taxRate,2,3);if(rate>BigInt(10000))throw Error("Tax must be 0–100%.");
 const products=lines.map(l=>{if(!l.description.trim()||l.description.trim().length>300)throw Error("Enter each description.");const qty=scaled(l.qty,3,6),price=scaled(l.rate,2,8);if(qty<=BigInt(0))throw Error("Quantity must be positive.");return qty*price;});
 const totals=products.map(p=>rounded(p,1000n));const sub=rounded(products.reduce((a,b)=>a+b,0n),1000n),tax=rounded(sub*rate,10000n);if(sub+tax>BigInt(10000000000))throw Error("Quote amount exceeds limit.");
 return {subtotal:Number(sub)/100,tax:Number(tax)/100,total:Number(sub+tax)/100,amounts:totals.map(v=>Number(v)/100),adjustment:Number(sub-totals.reduce((x,y)=>x+y,0n))/100};
}
export function calculateBusiness(revenue:string,expenses:string,jobs:string){
 const r=scaled(revenue,2,10),e=scaled(expenses,2,10);if(!/^[0-9]{1,8}$/.test(jobs))throw Error("Enter a whole number of jobs.");const n=Number(jobs);
 return {profit:Number(r-e)/100,margin:r===BigInt(0)?null:Number(r-e)/Number(r)*100,average:n===0?null:Number(r)/100/n};
}
// Only import explicit simple line-item tables; totals/placeholder rows never become items.
export function importQuote(text:string):QuoteLine[]{
 const out:QuoteLine[]=[];
 for(const line of text.split("\n")){
 if(!line.trim().startsWith("|"))continue;
 const cells=line.trim().split("|").slice(1,-1).map(x=>x.replace(/\*\*/g,"").trim());
 if(cells.length!==2&&cells.length!==4)continue;
 const desc=cells[0];if(!desc||desc.length>300||/subtotal|vat\b|\btax\b|total|discount|balance|deposit|amount due|^description$|^[-: ]+$/i.test(desc))continue;
 const price=(v:string)=>{const m=v.replace(/^(ZAR|R)\s*/i,"").replace(/,/g,"").trim();return /^\d{1,8}(\.\d{1,2})?$/.test(m)?m:"";};
 const qty=cells.length===4?cells[1]:"1",rate=price(cells.length===4?cells[2]:cells[1]);if(!rate||!/^\d{1,6}(\.\d{1,3})?$/.test(qty)||Number(qty)<=0)continue;
 out.push({description:desc,qty,rate});if(out.length>=50)break;
 }return out;
}
export function localDraft(task:string,lang:Language){
 const drafts={
 en:{quotation:"QUOTATION DRAFT\nCustomer: [enter customer]\nScope: [describe work]\nUse the quotation calculator for verified line items and tax.\nValidity: [date]\nPayment terms: [review]",announcement:"Subject: Team meeting\nHello team,\nPlease attend the meeting on [date] at [time], at [location].\nAgenda: safety, upcoming jobs and questions.\nRegards, [manager]", "business summary":"BUSINESS SUMMARY\nEnter actual revenue, expenses and completed jobs in the calculator.\nReview profit, margin, outstanding invoices and costs.\nAction: follow up on payments and review spending.", "job plan":"JOB PLAN\n1. Select job, employee, date, start and duration.\n2. Verify leave and overlaps in the scheduler.\n3. Inspect PPE and equipment; confirm site hazards.\n4. Obtain completion sign-off and record hours."},
 af:{quotation:"KWOTASIEKONSEP\nKliënt: [kliënt]\nOmvang: [werk]\nBereken bedrae en belasting in die kwotasiebouer.\nGeldig tot: [datum]\nBetalingsvoorwaardes: [hersien]",announcement:"Onderwerp: Spanvergadering\nHallo span,\nWoon asseblief die vergadering op [datum] om [tyd] by [plek] by.\nAgenda: veiligheid, komende werk en vrae.\nGroete, [bestuurder]","business summary":"SAKE-OORSIG\nVoer inkomste, uitgawes en voltooide take in die sakerekenaar in.\nHersien wins, marge en uitstaande fakture.","job plan":"WERKPLAN\n1. Kies taak, werknemer, datum en ure.\n2. Kontroleer verlof en oorvleueling.\n3. Inspekteer veiligheidstoerusting.\n4. Teken voltooiing en ure aan."},
 zu:{quotation:"ISILINGANISO SENTENGO\nIkhasimende: [ikhasimende]\nUmsebenzi: [incazelo]\nBala amanani nentela kuthuluzi lezilinganiso.\nKusebenza kuze kube: [usuku]\nImigomo yokukhokha: [hlola]",announcement:"Isihloko: Umhlangano wethimba\nSanibonani,\nSicela nize emhlanganweni ngo-[usuku] ngo-[isikhathi] e-[indawo].\nSizoxoxa ngokuphepha, imisebenzi ezayo nemibuzo.\nOzithobayo, [umphathi]","business summary":"ISIFINYEZO SEBHIZINISI\nFaka imali engenayo, izindleko nemisebenzi eqediwe kuthuluzi lokubala.\nHlola inzuzo, amaphesenti enzuzo nama-invoyisi angakhokhiwe.","job plan":"UHLELO LOMSEBENZI\n1. Khetha umsebenzi, isisebenzi, usuku namahora.\n2. Hlola ikhefu nokushayisana kwesikhathi.\n3. Hlola amathuluzi okuphepha.\n4. Qopha ukuqedwa komsebenzi namahora."}
 };return drafts[lang][task as keyof typeof drafts.en]||drafts[lang].announcement;
}
