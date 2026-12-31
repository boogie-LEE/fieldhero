"use client";
import {useCopy} from "./Language";
import {useState,useMemo} from "react";
import {labels} from "@/lib/pilot-labels";
import {cents,rand,qty,count,sum,formValues,time,title,type DeskProps,type Product,type Line,type Submit} from "./model";
import {Field,Pick,Amount,ReadCode,Panel} from "./Controls";
import {packPreview} from "@/lib/pack-stock";

const brands=["Carling Black Label","Castle Lager","Castle Lite","Heineken","Hansa Pilsener","Savanna","Hunters","Brutal Fruit","Flying Fish","Stella Artois","Windhoek","Corona"];
const boxes="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end";
function NewProduct({industry,send}:{industry:string;send:Submit}){
 const tr=useCopy();
 const profile=labels(industry), club=industry==="club";
 const [barcode,setBarcode]=useState("");
 return <Panel name={tr("Add product")} open>
  <form className={boxes} onSubmit={async e=>{
   e.preventDefault(); const form=e.currentTarget,f=formValues(form);
   const label=[f.brand,f.name,f.variant].map(s=>s.trim()).filter(Boolean).join(" · ");
   if(await send({kind:"product",label,brand:f.brand.trim(),variant:f.variant.trim(),category:f.category.trim(),sku:f.sku,
    barcode:barcode.trim(),branch:f.branch,unit:f.unit,pack:f.pack,size:+f.size,low:+f.low,price:cents(f.price),
    packPrice:cents(f.packPrice),supplier:f.supplier.trim(),expiry:f.expiry})){form.reset();setBarcode("")}
  }}>
   <Field label={tr("Category")} name="category" required items={profile.categories} defaultValue={profile.categories[0]}/>
   <Field label={tr("Brand")} name="brand" items={club?brands:undefined} placeholder={club?tr("Select or enter a brand"):tr("Optional")} maxLength={40}/>
   <Field label={tr("Product")} name="name" placeholder={club?tr("Lager"):tr("Item name")} required maxLength={48}/>
   <Field label={tr("Variant / size")} name="variant" maxLength={40} items={club?["Glass 330 ml","Glass 750 ml","Can 330 ml","Can 500 ml","Can 440 ml","Keg 30 L"]:undefined} placeholder={club?"Glass 750 ml":tr("Grade, size or type")}/>
   <Field label={tr("Unique stock code (SKU)")} name="sku" required/>
   <Field label={tr("Barcode")} name="barcode" value={barcode} onChange={e=>setBarcode(e.target.value)}/><ReadCode onRead={setBarcode}/>
   <Field label={tr("Branch / store")} name="branch" required defaultValue="Main" maxLength={50}/>
   <Field label={tr("Supplier")} name="supplier"/>
   <Field label={tr("Smallest unit")} name="unit" items={profile.units} defaultValue={profile.units[0]} required/>
   <Field label={tr("Pack name")} name="pack" items={["crate","case","six-pack","bag","box","tray","pallet"]} defaultValue={profile.pack} required/>
   <Field label={tr("Units in a sealed pack")} name="size" type="number" min={1} max={100000} defaultValue={club?24:industry==="poultry"?50:1} required/>
   <Amount label={tr("Selling price per unit")} name="price"/><Amount label={tr("Selling price per pack")} name="packPrice"/>
   <Field label={tr("Reorder at (units)")} name="low" type="number" min={0} defaultValue={0} required/>
   <Field label={tr("Expiry date")} name="expiry" type="date"/>
   <button className="btn-primary">{tr("Save product")}</button>
   <p className="text-xs sm:col-span-2">{tr("Use a separate code per variant or expiry batch. Choose a small enough unit for whole counts, such as grams. Record purchases after saving.")}</p>
  </form>
 </Panel>
}
const actions=[["price","Prices & reorder level"],["buy","Receive purchase"],["open","Open packs"],["withdraw","Employee use"],["waste","Damage / loss"],["count","Physical count"],["transfer","Transfer to branch"]];
function Movement({item,send,emp,event,staff}:{item:Product;send:Submit;emp:string;event:string;staff:boolean}){
 const tr=useCopy();
 const [kind,setKind]=useState(staff?"withdraw":"buy"),[packs,setPacks]=useState("0"),[singles,setSingles]=useState("0");
 const preview=kind==="price"?null:packPreview(item,kind,packs,kind==="open"?"0":singles);
 return <form className="space-y-3 pt-3 border-t" onSubmit={async e=>{
  e.preventDefault();const form=e.currentTarget,f=formValues(form);
  if(kind==="price"){
   await send({kind,item:item.id,rev:item.rev,price:cents(f.price),packPrice:cents(f.packPrice),low:+f.low});
   return;
  }
  if(!preview?.ok)return;
  if(await send({kind,emp:kind==="withdraw"?emp:"",event,note:f.note,
   lines:[{item:item.id,rev:item.rev,packs:Number(packs),singles:kind==="open"?0:Number(singles),cost:cents(f.cost||"0"),target:f.target||""}]})){form.reset();setPacks("0");setSingles("0")}
 }}>
 {!staff&&<Pick label={tr("Stock movement")} value={kind} choices={actions.map(([id,name])=>({id,name:tr(name)}))} change={value=>{setKind(value);setPacks("0");setSingles("0")}}/>}
 {kind==="count"&&<p>{tr("Enter the actual sealed and loose counts. Saving replaces the balance and records the difference.")}</p>}
 {kind==="withdraw"&&!staff&&!emp&&<p role="alert">{tr("Select an employee above before recording use.")}</p>}
 <div className={boxes} key={kind}>
  {kind==="price"?<>
   <Amount label={tr("Selling price per unit")} name="price" initial={String(item.meta.price/100)}/>
   <Amount label={tr("Selling price per pack")} name="packPrice" initial={String(item.meta.packPrice/100)}/>
   <Field label={tr("Reorder at (units)")} name="low" type="number" min={0} defaultValue={item.meta.low} required/>
  </>:<>
  <Field label={tr("Sealed · ")+item.meta.pack} name="packs" min={0} max={1000000000} step={1} type="number" value={packs} onChange={e=>setPacks(e.target.value)} required/>
  {kind!=="open"&&<Field label={tr("Loose · ")+item.meta.unit} name="singles" min={0} max={1000000000} step={1} type="number" value={singles} onChange={e=>setSingles(e.target.value)} required/>}
  {(kind==="buy"||kind==="count"&&!qty(item))&&<Amount label={tr("Total cost of this receipt")} name="cost" required/>}
  {kind==="transfer"&&<Field label={tr("Destination branch")} name="target" required maxLength={50}/>}
  <Field label={kind==="buy"?tr("Supplier / reference"):tr("Reason or note")} name="note" required={["withdraw","waste","count"].includes(kind)}/>
  </>}
  {preview&&<div className="rounded-lg border p-3 text-sm sm:col-span-2" role="status">{preview.ok?<><p><strong>{tr("Expected stock after movement")}: {preview.sealed} × {item.meta.pack} + {preview.loose} {tr("loose")}</strong></p><p>{preview.remaining} × {item.meta.unit} · {preview.change>0?"+":""}{preview.change} {tr("unit change")}{preview.opened>0&&" · "+preview.opened+" "+tr("packs opened")}</p>{!staff&&preview.costChange!==null&&<p>{tr("Estimated carrying value change")}: {rand(preview.costChange)}</p>}{!staff&&preview.remaining<=item.meta.low&&<p className="text-amber-700">{tr("At or below reorder level")}</p>}</>:<p className="text-amber-700">{tr(preview.message)}</p>}</div>}
  <button className="btn-primary" disabled={(kind==="withdraw"&&!staff&&!emp)||(kind!=="price"&&!preview?.ok)}>{kind==="buy"?tr("Record purchase"):kind==="price"?tr("Update prices & threshold"):kind==="withdraw"?tr("Record employee use"):tr(actions.find(x=>x[0]===kind)?.[1]||"")}</button>
 </div>
 </form>
}
export function Stock({data,send,industry,event,emp}:DeskProps){
 const tr=useCopy();
 const [filter,setFilter]=useState(""),[selected,select]=useState(""),[adding,add]=useState(false),[visible,setVisible]=useState(40);
 function searchStock(value:string){setFilter(value);setVisible(40)}
 const staff=data.role!=="owner",rows=data.entries||[];
 const history=useMemo(()=>{
  const map=new Map<string,{entry:typeof rows[number];amount:number;balance:number}[]>();
  for(const e of rows)for(const l of e.result.lines||[]){
   const list=map.get(l.item)||[];list.push({entry:e,amount:l.units,balance:l.balance});map.set(l.item,list);
   if(l.destination){const dst=map.get(l.destination)||[];dst.push({entry:e,amount:-l.units,balance:-1});map.set(l.destination,dst)}
  }
  return map;
 },[rows]);
 const items=data.products.filter(i=>[i.label,i.sku,i.meta.category,i.meta.barcode,i.branch].join(" ").toLowerCase().includes(filter.toLowerCase().trim()));
 return <>
 <div className="flex flex-wrap items-end gap-2"><div className="flex-1 min-w-[10rem]"><Field label={tr("Find stock")} name="search" placeholder={tr("Brand, code, branch…")} value={filter} onChange={e=>searchStock(e.target.value)}/></div>
 <ReadCode onRead={searchStock}/>{!staff&&!!data.products.length&&<button className="btn-primary" onClick={()=>add(!adding)}>{adding?tr("Close form"):tr("+ Product")}</button>}</div>
 {!staff&&(adding||!data.products.length)&&<NewProduct send={async c=>{const ok=await send(c);if(ok){add(false);setFilter("")}return ok}} industry={industry}/>}
 {!items.length&&<p>{data.products.length?tr("No matches."):tr("No detailed stock yet.")}</p>}
 {items.slice(0,visible).map(i=>{
  const movements=history.get(i.id)||[],sold=-sum(movements.filter(m=>["sale","refund"].includes(m.entry.kind)),m=>m.amount);
  const used=-sum(movements.filter(m=>["withdraw","waste"].includes(m.entry.kind)),m=>m.amount);
  const last7=-sum(movements.filter(m=>["sale","refund","withdraw","waste"].includes(m.entry.kind)&&Date.now()-Date.parse(m.entry.happened)>=0&&Date.now()-Date.parse(m.entry.happened)<604800000),m=>m.amount);
  return <article className="card p-4 space-y-3" key={i.id}>
   <div className="flex flex-wrap gap-2 justify-between"><div><h3 className="font-semibold">{i.label}</h3><p className="text-xs text-slate-500">{i.branch} · {i.sku} · {i.meta.category} {i.meta.supplier}</p></div>
   {!staff&&qty(i)<=i.meta.low&&<span className="text-amber-700 font-semibold">{tr("Reorder")}</span>}</div>
   <div className="flex flex-wrap gap-4 justify-between"><div><div className="text-2xl font-bold">{i.sealed} × {i.meta.pack} + {i.loose} {tr("loose")}</div>
   <div>{qty(i)} × {i.meta.unit} {tr("on hand ·")} {i.size} {tr("per")} {i.meta.pack}</div></div>
   {!staff&&<div><strong>{rand(i.value)}</strong><p>{tr("Stock value")}</p></div>}</div>
   {!staff&&<><p>{tr("Sold ·")} {count(i,sold,tr)}<br/>{tr("Used or lost ·")} {count(i,used,tr)}</p>
    <div className="text-xs text-slate-500">{i.meta.expiry&&tr("Expiry ")+i.meta.expiry+" · "}{last7>0?tr("About ")+Math.floor(qty(i)*7/last7)+tr(" days left at the last 7 days’ rate"):tr("No recent usage forecast")}</div></>}
   <button className="btn-secondary" aria-expanded={selected===i.id} onClick={()=>select(selected===i.id?"":i.id)}>{selected===i.id?tr("Close"):staff?tr("Log withdrawal"):tr("Move stock & history")}</button>
   {selected===i.id&&<><Movement key={i.rev} item={i} send={send} emp={emp} event={event} staff={staff}/>
   {movements.slice(0,20).map(m=><p key={m.entry.id} className="text-xs">{time(m.entry.happened)} · {tr(title(m.entry.kind))} {m.amount>0?"+":""}{m.amount} {m.balance>=0?"→ "+m.balance:tr("received")} · {m.entry.staff} {m.entry.request.note}</p>)}</>}
  </article>
 })}
 {items.length>visible&&<button className="btn-secondary w-full" onClick={()=>setVisible(v=>v+40)}>{tr("Show more stock")} ({items.length-visible})</button>}
 </>
}
export function Checkout({data,send,event,emp}:DeskProps){
 const tr=useCopy();
 const [basket,setBasket]=useState<Line[]>([]),[query,search]=useState(""),[discount,setDiscount]=useState("0"),[pay,setPay]=useState("cash");
 const owner=data.role==="owner",products=data.products;
 const [bundle,setBundle]=useState(""),[showAll,expand]=useState(false),[split,setSplit]=useState({cash:"",card:"",eft:""});
 const parseAmount=(v:string)=>{try{return cents(v)}catch{return null}};
 // Only the latest recipe for a name is offered. Never reuse historic prices or discounts.
 const bundles=new Map<string,Line[]>();
 if(owner)for(const row of data.entries){
  const name=row.kind==="sale"?row.request.bundle?.trim():"";
  if(!name||bundles.has(name)||!row.result.lines?.length)continue;
  const recipe:Line[]=[];
  for(const old of row.result.lines){
   const item=products.find(p=>p.id===old.item);
   if(item)recipe.push({item:item.id,rev:item.rev,packs:old.packs,singles:old.singles});
  }
  if(recipe.length===row.result.lines.length)bundles.set(name,recipe);
 }
 const matches=products.filter(i=>qty(i)>0&&[i.sku,i.meta.barcode,i.label,i.branch].join(" ").toLowerCase().includes(query.toLowerCase().trim()));
 const lines=basket.map(l=>({...l,product:products.find(i=>i.id===l.item)!}));
 const changed=lines.some(l=>!l.product||l.rev!==l.product.rev);
 const insufficient=lines.some(l=>l.product&&(l.packs>l.product.sealed||l.packs*l.product.size+l.singles>qty(l.product)));
 const gross=changed?0:sum(lines,l=>l.packs*l.product.meta.packPrice+l.singles*l.product.meta.price);
 const discountCents=owner?parseAmount(discount):0;
 const total=discountCents===null||!Number.isSafeInteger(gross)||discountCents>gross?null:gross-discountCents;
 const splitCents={cash:parseAmount(split.cash),card:parseAmount(split.card),eft:parseAmount(split.eft)};
 const validSplit=Object.values(splitCents).every(v=>v!==null),splitTotal=validSplit?Object.values(splitCents).reduce<number>((a,v)=>a+(v??0),0):null;
 const splitMatches=pay!=="split"||splitTotal!==null&&total!==null&&splitTotal===total;
 const canRecord=!changed&&!insufficient&&total!==null&&total>0&&total<=1000000000&&splitMatches&&basket.length>0;
 function add(i:Product,unit:"singles"|"packs",n:number){
   setBasket(previous=>{const current=previous.find(l=>l.item===i.id)||{item:i.id,rev:i.rev,packs:0,singles:0};const next={...current,[unit]:Math.max(0,current[unit]+n)};if(n>0&&!packPreview(i,"sale",next.packs,next.singles).ok)return previous;return [...previous.filter(l=>l.item!==i.id),next].filter(l=>l.packs||l.singles)});
 }
 return <>
 <div className="flex items-end flex-wrap gap-2"><Field label={tr("Find a product or scan its code")} name="sku" value={query} onChange={e=>search(e.target.value)}/><ReadCode onRead={search}/></div>
 {bundles.size>0&&<Panel name={tr("Saved bundles")}>
  <p>{tr("Start with an empty basket. Current prices apply.")}</p>
  <div className="flex gap-2 flex-wrap">{Array.from(bundles,([name,recipe])=><button type="button" key={name} className="btn-secondary" disabled={!!basket.length} onClick={()=>{setBasket(recipe);setDiscount("0");setBundle(name)}}>{name}</button>)}</div>
 </Panel>}
 {matches.length===0&&<p>{tr("No matching stock. Receive a purchase in Stock first.")}</p>}
 {matches.slice(0,showAll?matches.length:30).map(i=><div key={i.id} className="card p-3 space-y-2"><strong>{i.label}</strong> · {i.branch} · {qty(i)} {tr("available")}
 <div className="flex flex-wrap gap-2">
 <button className="btn-secondary" disabled={!i.meta.price} onClick={()=>add(i,"singles",1)}>+ {i.meta.unit} {rand(i.meta.price)}</button>
 <button className="btn-secondary" disabled={!i.meta.packPrice||!i.sealed} onClick={()=>add(i,"packs",1)}>+ {i.meta.pack} {rand(i.meta.packPrice)}</button>
 {i.size>6&&i.meta.price>0&&<button className="btn-secondary" onClick={()=>add(i,"singles",6)}>{tr("+ 6 loose")}</button>}
 </div></div>)}
 {matches.length>30&&!showAll&&<button className="btn-secondary" onClick={()=>expand(true)}>{tr("Show all products")}</button>}
 <form className="card p-4 space-y-3" onSubmit={async e=>{
  e.preventDefault();const form=e.currentTarget,f=formValues(form);
  if(!canRecord||total===null||discountCents===null)return;
  const amount=(m:keyof typeof splitCents)=>pay==="split"?splitCents[m]??0:pay===m?total:0;
  if(await send({kind:"sale",lines:basket,event,emp,bundle:bundle.trim(),discount:discountCents,cash:amount("cash"),card:amount("card"),eft:amount("eft")})){
   setBasket([]);setDiscount("0");setBundle("");setSplit({cash:"",card:"",eft:""});form.reset();search("")
  }
 }}>
 <div className="flex justify-between"><h3 className="font-semibold">{tr("Basket")}</h3><button type="button" className="underline" onClick={()=>{setBasket([]);setDiscount("0");setBundle("")}}>{tr("Clear")}</button></div>
 {changed?<p role="alert">{tr("Stock changed. Clear this basket and check the updated quantities.")}</p>:lines.map(l=><div key={l.item}>
 <p>{l.product.label} · {l.product.branch}</p>
 {(["packs","singles"] as const).map(key=>l[key]>0&&<div key={key} className="flex items-center gap-2 flex-wrap"><button className="btn-secondary" type="button" onClick={()=>add(l.product,key,-1)}>−</button><input className="input" aria-label={key+" · "+l.product.label} style={{width:"5rem"}} min="1" max="999999" type="number" value={l[key]} onChange={e=>{const n=Number(e.currentTarget.value);if(Number.isInteger(n)&&n>=1)add(l.product,key,n-l[key])}}/>{tr(key)}<button className="btn-secondary" type="button" onClick={()=>add(l.product,key,1)}>+</button>{rand(l[key]*(key==="packs"?l.product.meta.packPrice:l.product.meta.price))}</div>)}
 </div>)}
 {owner&&basket.length>0&&<Field label={tr("Save bundle on sale (optional name)")} name="bundle" maxLength={60} value={bundle} onChange={e=>setBundle(e.target.value)}/>}
 {insufficient&&<p role="alert">{tr("Insufficient sealed packs or available units")}</p>}
 <div className={boxes}>{owner&&<Field label={tr("Discount (R)")} name="discount" type="number" min="0" step=".01" value={discount} onChange={e=>setDiscount(e.target.value)}/>}
 <Pick label={tr("Payment method")} value={pay} choices={["cash","card","eft","split"].map(id=>({id,name:tr(id.toUpperCase())}))} change={setPay}/>
 {pay==="split"&&(["cash","card","eft"] as const).map(m=><Field key={m} label={tr(m.toUpperCase())+" (R)"} name={m} type="number" inputMode="decimal" min="0" max="10000000" step=".01" value={split[m]} onChange={e=>setSplit(old=>({...old,[m]:e.target.value}))}/>)}</div>
 {total===null&&<p role="alert">{tr("Check the discount and total.")}</p>}{pay==="split"&&splitTotal!==null&&total!==null&&<p role="status">{tr("Split recorded")}: {rand(splitTotal)} · {splitTotal===total?tr("Balanced"):splitTotal<total?tr("Still to allocate")+": "+rand(total-splitTotal):tr("Overallocated")+": "+rand(splitTotal-total)}</p>}
 <div className="text-2xl font-bold">{total===null?tr("Check total"):rand(total)}</div>
 <button className="btn-primary" disabled={!canRecord}>{tr("Record sale")}</button>
 <p className="text-xs">{tr("Simulated payments only. No money moves.")}</p></form>
 {owner&&<Panel name={tr("Reconcile cash")}><form className={boxes} onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await send({kind:"cashup",amount:cents(formValues(f).amount)}))f.reset()}}>
 <Amount name="amount" label={tr("Cash since last count, excluding float")} required/><button className="btn-primary">{tr("Close cash period")}</button></form></Panel>}
 </>
}
