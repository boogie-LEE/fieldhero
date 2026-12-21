(()=>{
"use strict";
const $=id=>document.getElementById(id),store="fh-offline-workspace-v1",enc=new TextEncoder(),dec=new TextDecoder();
const pack=b=>btoa(Array.from(b,x=>String.fromCharCode(x)).join("")),unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let key=null,salt=null,state=null,version=null,busy=false,generation=0,timer,leaseTimer;
const say=s=>{$("status").textContent=s};
function connection(){$("connection").dataset.online=String(navigator.onLine);$("connection").textContent=navigator.onLine?"Online — pending drafts can sync":"Offline — encrypted local workspace"}
function lock(){$("lockedLayout").hidden=false;$("stats").hidden=true;$("pass").type="password";$("showPass").textContent="Show";$("showPass").setAttribute("aria-pressed","false");$("showPass").setAttribute("aria-label","Show passphrase");generation++;key=null;state=null;version=null;clearTimeout(timer);clearTimeout(leaseTimer);$("workspace").hidden=true;$("records").replaceChildren();$("pending").replaceChildren();$("customer").replaceChildren();$("title").textContent="";$("lease").textContent="";$("draft").reset();$("pass").value="";say("Workspace locked.");}
function touch(){if(!state)return;clearTimeout(timer);timer=setTimeout(lock,300000);}
async function derive(pass,s){const m=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveKey"]);return crypto.subtle.deriveKey({name:"PBKDF2",salt:s,iterations:600000,hash:"SHA-256"},m,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);}
async function save(next,g){const k=key,iv=crypto.getRandomValues(new Uint8Array(12));const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(store)},k,enc.encode(JSON.stringify(next)));if(g!==generation)throw Error("Workspace locked");const record=JSON.stringify({salt:pack(salt),iv:pack(iv),data:pack(new Uint8Array(bytes))});
if(!navigator.locks)throw Error("This browser does not support safe offline writes. Use a current browser.");
await navigator.locks.request(store,()=>{if(g!==generation||localStorage.getItem(store)!==version)throw Error("Workspace changed in another tab. Lock and reopen.");localStorage.setItem(store,record);version=record;state=next;});}
async function request(url,options){const r=await fetch(url,{cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(20000),...options});if(!r.headers.get("content-type")?.includes("application/json"))throw Error("Sign in online and reopen this workspace.");const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||"Request failed"),{status:r.status});return data;}
function element(tag,text){const el=document.createElement(tag);el.textContent=text;return el}
function validLease(s){return Date.now()<s.expires&&Date.now()>=s.expires-8*3600000}
function scheduleExpiry(s){
 clearTimeout(leaseTimer);
 if(!validLease(s))return;
 leaseTimer=setTimeout(()=>{
   if(state?.snapshot!==s)return;
   if(validLease(s)){scheduleExpiry(s);return}
   lock();say("Offline access expired. Reconnect to refresh. Saved drafts are retained.");
 },Math.max(1,s.expires-Date.now()));
}
function render(){if(!state)return;const selected=$("customer").value;const s=state.snapshot,valid=validLease(s),manage=["owner","admin","manager"].includes(s.role);
scheduleExpiry(s);$("lockedLayout").hidden=true;$("workspace").hidden=false;$("stats").hidden=!valid;for(const [id,count] of [["statPending",state.queue.length],["statCustomers",s.customers.length],["statJobs",s.jobs.length],["statQuotes",s.quotes.length],["statInvoices",s.invoices.length]])$(id).textContent=valid?String(count):"—";$("quoteStat").hidden=!manage;$("invoiceStat").hidden=!manage;$("title").textContent=valid?s.business.name+" · "+s.role:"Offline workspace expired";const partial=Object.entries(s.recordCounts||{}).filter(([k,count])=>Array.isArray(s[k])&&typeof count==="number"&&count>s[k].length).map(([k,count])=>s[k].length+" of "+count+" "+k);$("lease").textContent=valid?"Cached until "+new Date(s.expires).toLocaleString()+(partial.length?". Partial snapshot: "+partial.join(", ")+". Reconnect to view uncached records.":!s.recordCounts?". Reconnect to confirm snapshot completeness.":""):"Cached records expired. Reconnect to refresh.";$("draft").hidden=!valid||!manage;$("sync").disabled=busy||!navigator.onLine;$("draft").querySelector("button[type=submit]").disabled=busy;
$("pending").replaceChildren(element("h3","Pending: "+state.queue.length));for(const d of state.queue){const a=element("article",valid?d.kind+" · "+d.name:"Encrypted pending operation");if(valid){const remove=element("button","Discard this pending operation");remove.type="button";remove.disabled=busy;remove.onclick=()=>discard(d.id);a.append(remove)}$("pending").append(a)}
$("records").replaceChildren();$("customer").replaceChildren();
if(valid){for(const c of s.customers){const opt=element("option",c.name);opt.value=c.id;$("customer").append(opt)}for(const d of state.queue.filter(x=>x.kind==="customer")){const opt=element("option",d.name+" (pending)");opt.value=d.id;$("customer").append(opt)}
const customerNames=new Map(s.customers.map(c=>[c.id,c.name]));
const customerLabel=x=>customerNames.has(x.customer_id)?" · "+customerNames.get(x.customer_id):"";
const money=n=>s.business.currency_code+" "+Number(n).toFixed(2);
function invoiceLabel(x){
 const total=Number(x.total),paid=Number(x.amount_paid);
 const info=x.amount_paid!=null&&Number.isFinite(paid)&&Number.isFinite(total)&&!["draft","cancelled","void"].includes(x.status)
   ?" · Paid "+money(paid)+" · "+(paid>total?"Credit ":"Due ")+money(Math.abs(Math.round(total*100)-Math.round(paid*100))/100):"";
 return x.invoice_number+customerLabel(x)+" · "+x.status+" · "+money(total)+info;
}
for(const [label,items,format] of [["Customers",s.customers,x=>x.name],["Jobs",s.jobs,x=>x.title+customerLabel(x)+" · "+x.status+(x.scheduled_date?" · "+x.scheduled_date:"")],["Quotes",s.quotes,x=>x.quote_number+customerLabel(x)+" · "+x.status+" · "+money(x.total)],["Invoices",s.invoices,invoiceLabel]]){if(!manage&&["Quotes","Invoices"].includes(label))continue;const details=document.createElement("details");details.append(element("summary",label+" ("+items.length+")"));for(const row of items){const item=element("article",format(row));if((label==="Jobs"||label==="Customers"&&manage)&&!state.queue.some(d=>d.target===row.id)){const btn=element("button",label==="Jobs"?"Change job status":"Edit customer name");btn.type="button";btn.disabled=busy;btn.onclick=()=>editRow(label,row);item.append(btn)}details.append(item)}$("records").append(details)}}
if(Array.from($("customer").options).some(o=>o.value===selected))$("customer").value=selected;toggle();}
function toggle(){const kind=$("kind").value;$("customerLabel").hidden=kind==="customer";$("amountLabel").hidden=!["quote","invoice"].includes(kind);$("customer").required=kind!=="customer";$("amount").required=["quote","invoice"].includes(kind);}
async function discard(id){
 if(busy||!state||!validLease(state.snapshot))return;
 if(state.queue.some(d=>d.kind!=="customer"&&d.customerId===id)){
   say("A pending draft uses this customer. Sync or discard the dependent draft first.");return;
 }
 if(!confirm("Discard this local operation? If already accepted online, this will not undo that change."))return;busy=true;const g=generation;try{await save({...state,queue:state.queue.filter(d=>d.id!==id)},g);say("Local operation discarded.")}catch(e){say(e.message)}finally{busy=false;if(state)render()}}
async function editRow(label,row){if(busy||!state||!validLease(state.snapshot))return;const s=state.snapshot,manage=["owner","admin","manager"].includes(s.role),job=label==="Jobs";if(!job&&!manage)return;if(state.queue.some(d=>d.target===row.id)){say("Sync or discard the existing edit first.");return}
const next=prompt(job?"New status: scheduled, in-progress, completed, cancelled":"New customer name",job?row.status:row.name);if(next===null)return;const value=next.trim();if(job?!["scheduled","in-progress","completed","cancelled"].includes(value):!value||value.length>200){say("Invalid value.");return}
if(state.queue.length>=200){say("Sync existing operations first.");return}const d={id:crypto.randomUUID(),userId:s.userId,businessId:s.businessId,kind:job?"job_status":"customer_name",target:row.id,name:job?row.title:row.name,base:job?{status:row.status}:{name:row.name},patch:job?{status:value}:{name:value}};
busy=true;const g=generation;try{await save({...state,queue:[...state.queue,d]},g);say("Encrypted edit queued.");touch()}catch(e){say(e.message)}finally{busy=false;if(state){render();if(navigator.onLine)void sync()}}}
async function clearVault(){if(busy||!state||!confirm("Permanently remove this device's encrypted workspace and all unsynced operations? Online records are not deleted."))return;busy=true;try{await navigator.locks.request(store,()=>{if(localStorage.getItem(store)!==version)throw Error("Workspace changed in another tab.");localStorage.removeItem(store)});$("unlock").disabled=true;$("accessTitle").textContent="Prepare your offline workspace";lock();say("Local workspace removed.")}catch(e){say(e.message)}finally{busy=false}}
async function open(setup){if(busy)return;busy=true;const g=++generation,pass=$("pass").value;$("pass").value="";try{if(pass.length<12)throw Error("Use a passphrase of at least 12 characters.");const raw=localStorage.getItem(store);if(setup&&raw)throw Error("A workspace already exists. Unlock it instead.");if(!setup&&!raw)throw Error("Download your workspace online first.");const record=raw?JSON.parse(raw):null;const nextSalt=record?unpack(record.salt):crypto.getRandomValues(new Uint8Array(16));const nextKey=await derive(pass,nextSalt);const next=record?JSON.parse(dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unpack(record.iv),additionalData:enc.encode(store)},nextKey,unpack(record.data)))):{snapshot:await request("/api/offline"),queue:[]};if(g!==generation)return;salt=nextSalt;key=nextKey;version=raw;state=next;if(setup){await save(next,g);$("unlock").disabled=false;$("accessTitle").textContent="Unlock your saved workspace";}if(setup||!navigator.onLine)render();touch();say("Workspace unlocked.");}catch(e){lock();say(e.message||"Unable to unlock.");}finally{busy=false;if(state){if(navigator.onLine&&!setup)void sync(true);else render();}}}
async function refreshSnapshot(snap,g){
 const fresh=await request("/api/offline?business="+encodeURIComponent(snap.businessId));
 if(g!==generation)return false;
 if(fresh.userId!==snap.userId||fresh.businessId!==snap.businessId){lock();say("Sign in to the original workspace to sync. Saved drafts are retained.");return false;}
 if(!validLease(fresh)){lock();say("The offline access period ended. Reconnect to refresh your workspace.");return false;}
 const manager=["owner","admin","manager"].includes(fresh.role);
 if(!manager&&state.queue.some(d=>d.kind!=="job_status")){
   lock();say("Manager access is required for the saved drafts. They are still encrypted on this device.");return false;
 }
 await save({...state,snapshot:fresh},g);
 return g===generation;
}
async function sync(opening=false){
 if(!state||busy||!navigator.onLine)return;
 busy=true;const g=generation;
 if(!opening)render();
 try{
 const snap=state.snapshot;
 if(!await refreshSnapshot(snap,g))return;
 render();
if(!state.queue.length){say("Workspace refreshed. No pending drafts.");return;}
while(state&&state.queue.length){
 const d=state.queue[0];
 if(!validLease(state.snapshot)||d.businessId!==snap.businessId||d.userId!==snap.userId)throw Error("Unlock your original workspace and refresh access.");
 const receipt=await request("/api/offline",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)});
 if(g!==generation)return;
 if(receipt?.id!==d.id||receipt.saved===false||receipt.error)throw Error("The server did not confirm this draft. Retry sync.");
 await save({...state,queue:state.queue.slice(1)},g);
}
if(await refreshSnapshot(snap,g))say("Workspace refreshed and all pending drafts synchronized.");
 }catch(e){
   if(g!==generation)return;
   if(e.status===401||e.status===403){
     // An explicit server refusal ends this cached lease. Preserve all queued work.
     if(e.status===403){
       try{await save({...state,snapshot:{...state.snapshot,expires:0}},g)}
       catch{if(g===generation){lock();say("Access denied. Device storage could not be updated. Reconnect before using this workspace.")}return}
     }
     if(g!==generation)return;
     lock();say("Access could not be confirmed. Sign in again. Encrypted drafts are retained.");
   }else if(opening&&!validLease(state.snapshot)){
     lock();say("Reconnect to refresh access. Encrypted drafts are retained.");
   }else{
     say("Sync paused. Unsynced drafts retained. "+e.message);
   }
 }finally{busy=false;if(state)render();}
}
$("showPass").onclick=()=>{const show=$("pass").type==="password";$("pass").type=show?"text":"password";$("showPass").textContent=show?"Hide":"Show";$("showPass").setAttribute("aria-pressed",String(show));$("showPass").setAttribute("aria-label",show?"Hide passphrase":"Show passphrase")};$("pass").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();if(localStorage.getItem(store))void open(false);else if(navigator.onLine)void open(true)}});$("clearVault").onclick=clearVault;$("setup").onclick=()=>open(true);$("unlock").onclick=()=>open(false);$("lock").onclick=lock;$("sync").onclick=sync;$("kind").onchange=toggle;
$("draft").onsubmit=async e=>{e.preventDefault();if(busy){say("Sync is running. Wait for it to finish, then save this draft.");return}if(!state||!validLease(state.snapshot))return;busy=true;const g=generation,s=state.snapshot;try{const kind=$("kind").value,d={id:crypto.randomUUID(),userId:s.userId,businessId:s.businessId,kind,name:$("name").value.trim(),customerId:$("customer").value,amount:$("amount").value,notes:$("notes").value.trim()};if(!d.name)throw Error("Enter a name or description.");if(!["owner","admin","manager"].includes(s.role))throw Error("This account cannot create drafts.");if(state.queue.length>=200)throw Error("Sync existing drafts first.");await save({...state,queue:[...state.queue,d]},g);$("draft").reset();say("Encrypted draft queued for synchronization.");render();touch();}catch(e){say(e.message)}finally{busy=false;if(state){render();if(navigator.onLine&&state.queue.length)void sync();}}};
window.addEventListener("online",()=>{connection();void sync()});window.addEventListener("offline",()=>{connection();if(state)render()});window.addEventListener("storage",e=>{if(e.key===null||e.key===store||e.key==="fh-offline-lock")lock()});document.addEventListener("visibilitychange",()=>{if(document.hidden)lock()});window.addEventListener("pagehide",lock);$("workspace").addEventListener("input",touch);$("workspace").addEventListener("pointerdown",touch);$("workspace").addEventListener("keydown",touch);setInterval(()=>{if(state&&!busy)render()},30000);connection();toggle();try{const existing=!!localStorage.getItem(store);$("accessTitle").textContent=existing?"Unlock your saved workspace":"Prepare your offline workspace";$("accessDescription").textContent=existing?"Use your offline passphrase to unlock this device.":"Connect to FieldHero and choose a separate passphrase before downloading.";if(!existing)$("unlock").disabled=true}catch{}
})();
