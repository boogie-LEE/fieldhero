// Draft balances are local estimates. The RPC checks the original revision, prices,
// role and available stock again in the same transaction as the ledger entry.
const OfflineStock=(()=>{
 "use strict";
 const $=id=>document.getElementById(id);
 const label=k=>({sale:"Sale",buy:"Purchase",withdraw:"Employee use",waste:"Damage / loss",count:"Physical count",open:"Open packs"})[k];
 const money=c=>"R "+(c/100).toFixed(2);
 function move(product,op){
  const i={...product},l=op.lines[0];
  if(i.rev!==l.rev)throw Error("Stock changed. Review the pending entry before continuing.");
  if(!Number.isSafeInteger(l.packs)||!Number.isSafeInteger(l.singles)||l.packs<0||l.singles<0)throw Error("Enter whole quantities.");
  const units=i.size*l.packs+l.singles;
  if(units===0&&op.kind!=="count")throw Error("Enter a quantity.");
  if(op.kind==="count"){i.sealed=l.packs;i.loose=l.singles}
  else if(op.kind==="buy"){i.sealed+=l.packs;i.loose+=l.singles}
  else if(op.kind==="open"){i.sealed-=l.packs;i.loose+=l.packs*i.size}
  else{
   const opened=Math.max(0,Math.ceil((l.singles-i.loose)/i.size));
   i.sealed-=l.packs+opened;i.loose+=opened*i.size-l.singles;
  }
  if(i.sealed<0||i.loose<0)throw Error("Insufficient sealed packs or available units");
  if(i.sealed*i.size+i.loose>1000000000)throw Error("Check number of units");
  i.rev++;
  return i;
 }
 function projected(s,queue){
  const items=new Map(s.register.products.map(i=>[i.id,i]));
  const blocked=new Set();
  for(const d of queue){
   if(d.kind!=="register")continue;
   const id=d.operation.lines[0].item;
   try{
    if(!items.has(id)||blocked.has(id))throw Error();
    items.set(id,move(items.get(id),d.operation))
   }catch{blocked.add(id)}
  }
  return {items,blocked};
 }
 function price(i,l){
  if((l.packs&&!i.packPrice)||(l.singles&&!i.price))throw Error("Set the selling price first");
  const n=i.price*l.singles+i.packPrice*l.packs;
  if(!Number.isSafeInteger(n)||n<0||n>1000000000)throw Error("Sale exceeds pilot limit");
  return n;
 }
 function advance(s,d){
   if(d.kind!=="register")return s;
   const l=d.operation.lines[0];
   return {...s,register:{...s.register,products:s.register.products.map(i=>
    i.id===l.item&&l.rev===i.rev?move(i,d.operation):i)}};
 }
 function install({current,submit,review,translate}){
  const t=translate;
  function reset(){
   $("stockPanel").hidden=true;$("stockForm").reset();
   for(const key of ["stockItem","stockEmployee","stockEvent","stockEstimate","stockBalance"])$(key).replaceChildren();
  }
  function options(id,items,placeholder){
   const el=$(id),prev=el.value;
   const opts=items.map(i=>new Option(i.name,i.id));
   if(placeholder)opts.unshift(new Option(t(placeholder),""));
   el.replaceChildren(...opts);
   if(opts.some(o=>o.value===prev))el.value=prev;
  }
  function compute(i){
   const kind=$("stockKind").value;
   const l={item:i.id,rev:i.rev,packs:Number($("stockPacks").value),
    singles:kind==="open"?0:Number($("stockSingles").value),
    cost:$("purchaseLabel").hidden?0:Math.round(Number($("stockCost").value)*100)};
   const op={kind,emp:$("employeeLabel").hidden?"":$("stockEmployee").value,event:$("stockEvent").value,
    note:$("stockNote").value.trim(),lines:[l],cash:0,card:0,eft:0};
   if(kind==="sale")op[$("stockPay").value]=price(i,l);
   return op;
  }
  function display(i){return i.sealed+" × "+i.pack+" + "+i.loose+" "+t("loose")+" · "+(i.sealed*i.size+i.loose)+" × "+i.unit}
  function preview(){
   const state=current();if(!state)return;
   const {items,blocked}=projected(state.snapshot,state.queue),i=items.get($("stockItem").value);
   const kind=$("stockKind").value;
   $("queueStock").disabled=true;
   $("stockEstimate").textContent="";
   $("stockBalance").textContent=i?display(i):t("Receive stock online first.");
   if(!i)return;
   $("looseLabel").hidden=kind==="open";$("stockSingles").disabled=kind==="open";
   $("purchaseLabel").hidden=kind!=="buy"&&!(kind==="count"&&!i.loose&&!i.sealed);
   $("stockCost").disabled=$("purchaseLabel").hidden;$("stockCost").required=!$("stockCost").disabled;
   $("paymentLabel").hidden=kind!=="sale";$("employeeLabel").hidden=!["sale","withdraw"].includes(kind);
   $("stockEmployee").required=kind==="withdraw";$("stockNote").required=["withdraw","waste","count"].includes(kind);
   if(blocked.has(i.id)){$("stockEstimate").textContent=t("Stock changed. Review the pending entry before continuing.");return}
   try{
    const op=compute(i),next=move(i,op);
    $("stockEstimate").textContent=(kind==="sale"?money(op.cash+op.eft+op.card)+" · ":"")+t("After sync")+" · "+display(next);
    $("queueStock").disabled=false;
   }catch(e){$("stockEstimate").textContent=t(e.message)}
  }
  function render(state){
   if(!state?.snapshot.register)return reset();
   const s=state.snapshot;
   $("stockPanel").hidden=false;
   options("stockItem",s.register.products.map(i=>({id:i.id,name:i.label+" · "+i.branch+" · "+i.sku})));
   options("stockEmployee",s.register.employees,"Select employee");
   options("stockEvent",s.jobs.map(x=>({id:x.id,name:x.title})),"Select booking");
   $("stockForm").hidden=!s.register.products.length;
   $("stockHelp").textContent=t(s.register.products.length?"Record one product per entry. Payments are simulated. Totals are estimates until sync.":"Receive stock online first.");
   preview();
  }
  function detail(d){
   const op=d.operation,l=op.lines[0],total=op.cash+op.card+op.eft;
   return t(label(op.kind))+" · "+d.name+" · "+l.packs+" "+t("packs")+" + "+l.singles+" "+t("loose")+
    (total?" · "+money(total):l.cost?" · "+money(l.cost):"")+(op.note?" · "+op.note:"");
  }
  function resolve(d,el){
   const l=d.operation.lines[0],s=current()?.snapshot;
   const i=s?.register?.products.find(i=>i.id===l.item);
   if(!i)return;
   const btn=document.createElement("button");btn.type="button";btn.textContent=t("Review change");
   btn.onclick=()=>{
    const corrected={...d,operation:{...d.operation,lines:[{...l,rev:i.rev}]}};
    try{
     const next=move(i,corrected.operation);
     if(d.operation.kind==="sale"&&price(i,l)!==d.operation.cash+d.operation.card+d.operation.eft)throw Error("Price changed. Check the sale online before recording it again.");
     if(confirm(detail(d)+"\n"+t("Current stock")+" · "+display(i)+"\n"+t("After sync")+" · "+display(next)+"\n"+t("Apply to the updated stock?")))void review(corrected);
    }catch(e){alert(t(e.message))}
   };el.append(btn);
  }
  $("stockForm").oninput=preview;$("stockForm").onchange=preview;
  $("stockForm").onsubmit=async e=>{
   e.preventDefault();
   const state=current();if(!state)return;
   const {items,blocked}=projected(state.snapshot,state.queue),i=items.get($("stockItem").value);
   if(!i||blocked.has(i.id))return;
   try{
    const op=compute(i);move(i,op);
    if(op.kind==="count"&&!confirm(t("Replace the balance with this physical count?")))return;
    if(await submit({kind:"register",name:i.label+" · "+i.branch,operation:op})){
     $("stockPacks").value="0";$("stockSingles").value="0";$("stockCost").value="";$("stockNote").value="";preview();
    }
   }catch(e){alert(t(e.message))}
  };
  return {render,reset,detail,resolve};
 }
 return {install,advance};
})();
