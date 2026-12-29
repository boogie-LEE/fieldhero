"use client";
import {useState,useMemo} from "react";
import {labels} from "@/lib/pilot-labels";
import {cents,rand,qty,count,sum,formValues,time,title,type DeskProps,type Product,type Line,type Submit} from "./model";
import {Field,Pick,Amount,ReadCode,Panel} from "./Controls";

const brands=["Carling Black Label","Castle Lager","Castle Lite","Heineken","Hansa Pilsener","Savanna","Hunters","Brutal Fruit","Flying Fish","Stella Artois","Windhoek","Corona"];
const boxes="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end";
function NewProduct({industry,send}:{industry:string;send:Submit}){
 const profile=labels(industry), club=industry==="club";
 const [barcode,setBarcode]=useState("");
 return <Panel name="Add product" open>
  <form className={boxes} onSubmit={async e=>{
   e.preventDefault(); const form=e.currentTarget,f=formValues(form);
   const label=[f.brand,f.name,f.variant].map(s=>s.trim()).filter(Boolean).join(" · ");
   if(await send({kind:"product",label,brand:f.brand.trim(),variant:f.variant.trim(),category:f.category.trim(),sku:f.sku,
    barcode:barcode.trim(),branch:f.branch,unit:f.unit,pack:f.pack,size:+f.size,low:+f.low,price:cents(f.price),
    packPrice:cents(f.packPrice),supplier:f.supplier.trim(),expiry:f.expiry})){form.reset();setBarcode("")}
  }}>
   <Field label="Category" name="category" required items={profile.categories} defaultValue={profile.categories[0]}/>
   <Field label="Brand" name="brand" items={club?brands:undefined} placeholder={club?"Select or enter a brand":"Optional"} maxLength={40}/>
   <Field label="Product" name="name" placeholder={club?"Lager":"Item name"} required maxLength={48}/>
   <Field label="Variant / size" name="variant" maxLength={40} items={club?["Glass 330 ml","Glass 750 ml","Can 330 ml","Can 500 ml","Can 440 ml","Keg 30 L"]:undefined} placeholder={club?"Glass 750 ml":"Grade, size or type"}/>
   <Field label="Unique stock code (SKU)" name="sku" required/>
   <Field label="Barcode" name="barcode" value={barcode} onChange={e=>setBarcode(e.target.value)}/><ReadCode onRead={setBarcode}/>
   <Field label="Branch / store" name="branch" required defaultValue="Main" maxLength={50}/>
   <Field label="Supplier" name="supplier"/>
   <Field label="Smallest unit" name="unit" items={profile.units} defaultValue={profile.units[0]} required/>
   <Field label="Pack name" name="pack" items={["crate","case","six-pack","bag","box","tray","pallet"]} defaultValue={profile.pack} required/>
   <Field label="Units in a sealed pack" name="size" type="number" min={1} max={100000} defaultValue={club?24:industry==="poultry"?50:1} required/>
   <Amount label="Selling price per unit" name="price"/><Amount label="Selling price per pack" name="packPrice"/>
   <Field label="Reorder at (units)" name="low" type="number" min={0} defaultValue={0} required/>
   <Field label="Expiry date" name="expiry" type="date"/>
   <button className="btn-primary">Save product</button>
   <p className="text-xs sm:col-span-2">Use a separate code per variant or expiry batch. Choose a small enough unit for whole counts, such as grams. Record purchases after saving.</p>
  </form>
 </Panel>
}
const actions=[["price","Prices & reorder level"],["buy","Receive purchase"],["open","Open packs"],["withdraw","Employee use"],["waste","Damage / loss"],["count","Physical count"],["transfer","Transfer to branch"]];
function Movement({item,send,emp,event,staff}:{item:Product;send:Submit;emp:string;event:string;staff:boolean}){
 const [kind,setKind]=useState(staff?"withdraw":"buy");
 return <form className="space-y-3 pt-3 border-t" onSubmit={async e=>{
  e.preventDefault();const form=e.currentTarget,f=formValues(form);
  if(kind==="price"){
   await send({kind,item:item.id,rev:item.rev,price:cents(f.price),packPrice:cents(f.packPrice),low:+f.low});
   return;
  }
  if(await send({kind,emp:kind==="withdraw"?emp:"",event,note:f.note,
   lines:[{item:item.id,rev:item.rev,packs:+f.packs,singles:Number(f.singles||0),cost:cents(f.cost||"0"),target:f.target||""}]}))form.reset();
 }}>
 {!staff&&<Pick label="Stock movement" value={kind} choices={actions.map(([id,name])=>({id,name}))} change={setKind}/>}
 {kind==="count"&&<p>Enter the actual sealed and loose counts. Saving replaces the balance and records the difference.</p>}
 {kind==="withdraw"&&!staff&&!emp&&<p role="alert">Select an employee above before recording use.</p>}
 <div className={boxes} key={kind}>
  {kind==="price"?<>
   <Amount label="Selling price per unit" name="price" initial={String(item.meta.price/100)}/>
   <Amount label="Selling price per pack" name="packPrice" initial={String(item.meta.packPrice/100)}/>
   <Field label="Reorder at (units)" name="low" type="number" min={0} defaultValue={item.meta.low} required/>
  </>:<>
  <Field label={"Sealed · "+item.meta.pack} name="packs" min={0} type="number" defaultValue={0} required/>
  {kind!=="open"&&<Field label={"Loose · "+item.meta.unit} name="singles" min={0} type="number" defaultValue={0} required/>}
  {(kind==="buy"||kind==="count"&&!qty(item))&&<Amount label="Total cost of this receipt" name="cost" required/>}
  {kind==="transfer"&&<Field label="Destination branch" name="target" required maxLength={50}/>}
  <Field label={kind==="buy"?"Supplier / reference":"Reason or note"} name="note" required={["withdraw","waste","count"].includes(kind)}/>
  </>}
  <button className="btn-primary" disabled={kind==="withdraw"&&!staff&&!emp}>{kind==="buy"?"Record purchase":kind==="price"?"Update prices & threshold":kind==="withdraw"?"Record employee use":actions.find(x=>x[0]===kind)?.[1]}</button>
 </div>
 </form>
}
export function Stock({data,send,industry,event,emp}:DeskProps){
 const [filter,setFilter]=useState(""),[selected,select]=useState(""),[adding,add]=useState(false);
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
 <div className="flex flex-wrap items-end gap-2"><div className="flex-1 min-w-[10rem]"><Field label="Find stock" name="search" placeholder="Brand, code, branch…" value={filter} onChange={e=>setFilter(e.target.value)}/></div>
 <ReadCode onRead={setFilter}/>{!staff&&!!data.products.length&&<button className="btn-primary" onClick={()=>add(!adding)}>{adding?"Close form":"+ Product"}</button>}</div>
 {!staff&&(adding||!data.products.length)&&<NewProduct send={async c=>{const ok=await send(c);if(ok){add(false);setFilter("")}return ok}} industry={industry}/>}
 {!items.length&&<p>{data.products.length?"No matches.":"No detailed stock yet."}</p>}
 {items.map(i=>{
  const movements=history.get(i.id)||[],sold=-sum(movements.filter(m=>["sale","refund"].includes(m.entry.kind)),m=>m.amount);
  const used=-sum(movements.filter(m=>["withdraw","waste"].includes(m.entry.kind)),m=>m.amount);
  const last7=-sum(movements.filter(m=>["sale","refund","withdraw"].includes(m.entry.kind)&&Date.now()-Date.parse(m.entry.happened)<604800000),m=>m.amount);
  return <article className="card p-4 space-y-3" key={i.id}>
   <div className="flex flex-wrap gap-2 justify-between"><div><h3 className="font-semibold">{i.label}</h3><p className="text-xs text-slate-500">{i.branch} · {i.sku} · {i.meta.category} {i.meta.supplier}</p></div>
   {!staff&&qty(i)<=i.meta.low&&<span className="text-amber-700 font-semibold">Reorder</span>}</div>
   <div className="flex flex-wrap gap-4 justify-between"><div><div className="text-2xl font-bold">{i.sealed} × {i.meta.pack} + {i.loose} loose</div>
   <div>{qty(i)} × {i.meta.unit} on hand · {i.size} per {i.meta.pack}</div></div>
   {!staff&&<div><strong>{rand(i.value)}</strong><p>Stock value</p></div>}</div>
   {!staff&&<><p>Sold · {count(i,sold)}<br/>Used or lost · {count(i,used)}</p>
    <div className="text-xs text-slate-500">{i.meta.expiry&&"Expiry "+i.meta.expiry+" · "}{last7>0?"About "+Math.floor(qty(i)*7/last7)+" days left at the last 7 days’ rate":"No recent usage forecast"}</div></>}
   <button className="btn-secondary" aria-expanded={selected===i.id} onClick={()=>select(selected===i.id?"":i.id)}>{selected===i.id?"Close":staff?"Log withdrawal":"Move stock & history"}</button>
   {selected===i.id&&<><Movement key={i.rev} item={i} send={send} emp={emp} event={event} staff={staff}/>
   {movements.slice(0,20).map(m=><p key={m.entry.id} className="text-xs">{time(m.entry.happened)} · {title(m.entry.kind)} {m.amount>0?"+":""}{m.amount} {m.balance>=0?"→ "+m.balance:"received"} · {m.entry.staff} {m.entry.request.note}</p>)}</>}
  </article>
 })}
 </>
}
export function Checkout({data,send,event,emp}:DeskProps){
 const [basket,setBasket]=useState<Line[]>([]),[query,search]=useState(""),[discount,setDiscount]=useState("0"),[pay,setPay]=useState("cash");
 const owner=data.role==="owner",products=data.products;
 const matches=products.filter(i=>qty(i)>0&&[i.sku,i.meta.barcode,i.label,i.branch].join(" ").toLowerCase().includes(query.toLowerCase().trim()));
 const lines=basket.map(l=>({...l,product:products.find(i=>i.id===l.item)!}));
 const changed=lines.some(l=>!l.product||l.rev!==l.product.rev);
 const total=changed?0:sum(lines,l=>l.packs*l.product.meta.packPrice+l.singles*l.product.meta.price)-Math.round(100*Number(discount));
 function add(i:Product,unit:"singles"|"packs",n:number){
   const current=basket.find(l=>l.item===i.id)||{item:i.id,rev:i.rev,packs:0,singles:0};
   const next={...current,[unit]:current[unit]+n};
   setBasket([...basket.filter(l=>l.item!==i.id),next].filter(l=>l.packs||l.singles));
 }
 return <>
 <div className="flex items-end flex-wrap gap-2"><Field label="Find a product or scan its code" name="sku" value={query} onChange={e=>search(e.target.value)}/><ReadCode onRead={search}/></div>
 {matches.length===0&&<p>No matching stock. Receive a purchase in Stock first.</p>}
 {matches.slice(0,30).map(i=><div key={i.id} className="card p-3 space-y-2"><strong>{i.label}</strong> · {i.branch} · {qty(i)} available
 <div className="flex flex-wrap gap-2">
 <button className="btn-secondary" disabled={!i.meta.price} onClick={()=>add(i,"singles",1)}>+ {i.meta.unit} {rand(i.meta.price)}</button>
 <button className="btn-secondary" disabled={!i.meta.packPrice||!i.sealed} onClick={()=>add(i,"packs",1)}>+ {i.meta.pack} {rand(i.meta.packPrice)}</button>
 {i.size>6&&i.meta.price>0&&<button className="btn-secondary" onClick={()=>add(i,"singles",6)}>+ 6 loose</button>}
 </div></div>)}
 <form className="card p-4 space-y-3" onSubmit={async e=>{
  e.preventDefault();const form=e.currentTarget,f=formValues(form);
  const amount=(m:string)=>pay==="split"?cents(f[m]):pay===m?total:0;
  if(await send({kind:"sale",lines:basket,event,emp,discount:cents(discount),cash:amount("cash"),card:amount("card"),eft:amount("eft")})){
   setBasket([]);setDiscount("0");form.reset();search("")
  }
 }}>
 <div className="flex justify-between"><h3 className="font-semibold">Basket</h3><button type="button" className="underline" onClick={()=>setBasket([])}>Clear</button></div>
 {changed?<p role="alert">Stock changed. Clear this basket and check the updated quantities.</p>:lines.map(l=><div key={l.item}>
 <p>{l.product.label} · {l.product.branch}</p>
 {(["packs","singles"] as const).map(key=>l[key]>0&&<div key={key} className="flex items-center gap-2 flex-wrap"><button className="btn-secondary" type="button" onClick={()=>add(l.product,key,-1)}>−</button><input className="input" aria-label={key+" · "+l.product.label} style={{width:"5rem"}} min="1" max="999999" type="number" value={l[key]} onChange={e=>{const n=Number(e.currentTarget.value);if(Number.isInteger(n)&&n>=1)add(l.product,key,n-l[key])}}/>{key}<button className="btn-secondary" type="button" onClick={()=>add(l.product,key,1)}>+</button>{rand(l[key]*(key==="packs"?l.product.meta.packPrice:l.product.meta.price))}</div>)}
 </div>)}
 <div className={boxes}>{owner&&<Field label="Discount (R)" name="discount" type="number" min="0" step=".01" value={discount} onChange={e=>setDiscount(e.target.value)}/>}
 <Pick label="Payment method" value={pay} choices={["cash","card","eft","split"].map(id=>({id,name:id.toUpperCase()}))} change={setPay}/>
 {pay==="split"&&["cash","card","eft"].map(m=><Amount key={m} label={m.toUpperCase()} name={m}/>)}</div>
 <div className="text-2xl font-bold">{rand(total)}</div>
 <button className="btn-primary" disabled={changed||total<=0||!basket.length}>Record sale</button>
 <p className="text-xs">Simulated payments only. No money moves.</p></form>
 {owner&&<Panel name="Reconcile cash"><form className={boxes} onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await send({kind:"cashup",amount:cents(formValues(f).amount)}))f.reset()}}>
 <Amount name="amount" label="Cash since last count, excluding float" required/><button className="btn-primary">Close cash period</button></form></Panel>}
 </>
}
