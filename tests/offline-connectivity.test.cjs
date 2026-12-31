// Exercises the exact browser-side functions against fictional records and fake timers.
// No browser, database credentials, live customer data or external requests are required.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname,"../public/offline-workspace.js"),"utf8");
function section(start,end){
  const a=source.indexOf(start), b=source.indexOf(end,a);
  assert(a>=0&&b>a,"Offline source section must exist");
  return source.slice(a,b);
}
const requestSource=section("async function request(","function cancelRetry(");
const retrySource=section("function cancelRetry(","function element(");
const syncSource=section("async function sync(","$(\"showPass\").onclick");
function context(overrides={}){
  let serial=0;
  const scheduled=new Map();
  const ctx=vm.createContext({
    navigator:{onLine:true}, generation:1, state:{snapshot:{businessId:"b",userId:"u",expires:Date.now()+60000},queue:[{id:"draft-one",businessId:"b",userId:"u",kind:"job_status"}]},
    retryTimer:undefined,retryCount:0,retryDelays:[10000,30000,60000],
    busy:false,edit:null,uploading:false,conflict:null,paused:false,stockAPI:null,
    validLease:s=>s.expires>Date.now(), updateControls(){},render(){},say(){},t:s=>s,failure:e=>e.message,
    setTimeout(fn,delay){const id=++serial;scheduled.set(id,{fn,delay});return id;},
    clearTimeout(id){scheduled.delete(id);}, AbortSignal,
    ...overrides,
  });
  return {ctx,scheduled};
}
function response(status,read){
  return {status,ok:status>=200&&status<300,headers:{get:()=>"application/json"},json:read};
}
test("Cached offline UI shows checking until server reachability is confirmed",()=>{
  const elements=new Map();
  const {ctx}=context({location:{pathname:"/offline-workspace.html"},prepared:false,state:null,
    $:id=>{if(!elements.has(id))elements.set(id,{dataset:{}});return elements.get(id);}});
  vm.runInContext(section("let reachable=","function access("),ctx);
  ctx.connection();
  assert.equal(elements.get("connection").textContent,"Checking connection");
  assert.equal(elements.get("connection").dataset.online,"false");
  assert.equal(elements.get("setup").disabled,false);
  ctx.connection(true);
  assert.equal(elements.get("connection").textContent,"Online");
  ctx.connection(false);
  assert.equal(elements.get("connection").textContent,"No connection");
  ctx.connection(null);
  assert.equal(elements.get("connection").textContent,"Checking connection");
  ctx.navigator.onLine=false;
  ctx.connection(false);
  assert.equal(elements.get("connection").textContent,"Offline");
});
test("A dropped response body is a retryable transport error, not a confirmed online request",async()=>{
  const calls=[];
  const {ctx}=context({fetch:async()=>response(200,async()=>{throw new TypeError("connection lost")}),connection:v=>calls.push(v)});
  vm.runInContext(requestSource,ctx);
  await assert.rejects(ctx.request("/api/offline",{method:"POST"}),e=>e.transientNetwork===true);
  assert.deepEqual(calls,[false]);
  ctx.fetch=async()=>response(200,async()=>({id:"draft-one"}));
  assert.equal((await ctx.request("/api/offline")).id,"draft-one");
  assert.deepEqual(calls,[false,true]);
});
test("Explicit permission and conflict responses never become automatic network retries",async()=>{
  const {ctx}=context({connection(){},fetch:async()=>response(403,async()=>({error:"Access denied"}))});
  vm.runInContext(requestSource,ctx);
  await assert.rejects(ctx.request("/api/offline"),e=>e.status===403&&e.transientNetwork!==true);
  ctx.fetch=async()=>response(409,async()=>{throw new TypeError("body lost")});
  await assert.rejects(ctx.request("/api/offline"),e=>e.status===409&&e.transientNetwork!==true);
});
test("Retry is bounded, cancelled and limited to the same unlocked workspace generation",()=>{
  const calls=[];
  const {ctx,scheduled}=context({sync:(...args)=>calls.push(args)});
  vm.runInContext(retrySource,ctx);
  for(const expected of [10000,30000,60000]){
    ctx.scheduleRetry(1);
    assert.equal(scheduled.size,1);
    const [id,entry]=[...scheduled][0];assert.equal(entry.delay,expected);
    scheduled.delete(id);entry.fn();
  }
  assert.equal(calls.length,3);
  assert.deepEqual(calls,[[false,true],[false,true],[false,true]]);
  ctx.scheduleRetry(1);assert.equal(scheduled.size,0);
  ctx.cancelRetry();ctx.scheduleRetry(1);
  const [staleId,entry]=[...scheduled][0];scheduled.delete(staleId);ctx.generation++;entry.fn();
  assert.equal(calls.length,3,"a stale timer must not sync another workspace");
  ctx.cancelRetry();ctx.navigator.onLine=false;ctx.scheduleRetry(2);
  assert.equal(scheduled.size,0);
  ctx.navigator.onLine=true;ctx.state.snapshot.expires=0;ctx.scheduleRetry(2);
  assert.equal(scheduled.size,0);
});
test("Interrupted upload retains its original operation ID for recovery without an online event",async()=>{
  const posts=[], applied=new Set();let pending;
  const {ctx,scheduled}=context({
    refreshSnapshot:async()=>true,
    request:async(_url,options)=>{
      const draft=JSON.parse(options.body);posts.push(draft.id);
      if(!applied.has(draft.id)){
        applied.add(draft.id);
        throw Object.assign(new Error("Connection lost after acceptance"),{transientNetwork:true});
      }
      return {id:draft.id,alreadySaved:true};
    },
    save:async next=>{ctx.state=next;},
  });
  vm.runInContext(retrySource+syncSource,ctx);
  const realSync=ctx.sync;
  ctx.sync=(...args)=>{pending=realSync(...args);return pending;};
  await ctx.sync();
  assert.equal(ctx.state.queue.length,1);
  assert.equal(scheduled.size,1);
  const [id,entry]=[...scheduled][0];scheduled.delete(id);entry.fn();await pending;
  assert.deepEqual(posts,["draft-one","draft-one"]);
  assert.equal(applied.size,1);
  assert.equal(ctx.state.queue.length,0);
  assert.equal(scheduled.size,0);
});
test("Server conflicts retain the waiting operation and require human review",async()=>{
  const {ctx,scheduled}=context({
    refreshSnapshot:async()=>true,
    request:async()=>{throw Object.assign(new Error("Edit could not be confirmed"),{status:409});},
  });
  vm.runInContext(retrySource+syncSource,ctx);
  await ctx.sync();
  assert.equal(ctx.state.queue.length,1);
  assert.equal(ctx.conflict,"draft-one");
  assert.equal(scheduled.size,0);
});
