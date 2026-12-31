const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const source=fs.readFileSync("public/sw.js","utf8");
function harness(){
 const listeners={},calls=[],fallback={offline:true},online={online:true};
 let unavailable=false;
 const cache={addAll:async paths=>{calls.push(["precache",...paths])},match:async path=>{calls.push(["match",path]);return fallback}};
 const self={location:{origin:"https://fieldhero.example"},addEventListener:(name,fn)=>listeners[name]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 vm.runInNewContext(source,{self,URL,Response,caches:{open:async()=>cache,keys:async()=>["fieldhero-offline-old","unrelated"],delete:async k=>calls.push(["delete",k])},fetch:async req=>{calls.push(["fetch",req.url]);if(unavailable)throw Error("offline");return online}});
 return {calls,fallback,online,fail:()=>{unavailable=true},event(name){let p;listeners[name]({waitUntil:x=>p=x});return p},request(path,method="GET",mode="navigate"){let p;listeners.fetch({request:{url:new URL(path,self.location.origin).href,method,mode},respondWith:x=>p=x});return p}};
}
test("installation precaches only public offline assets",async()=>{const h=harness();await h.event("install");assert.deepEqual(h.calls[0],["precache","/offline.html","/offline-notebook.js","/offline-workspace.html","/offline-workspace.js","/offline-stock.js","/pilot-copy.json","/offline-assistant.html","/offline-assistant.js"])});
test("activation removes only obsolete FieldHero offline caches",async()=>{const h=harness();await h.event("activate");assert.deepEqual(h.calls,[["delete","fieldhero-offline-old"]])});
test("online navigation uses network and does not cache authenticated content",async()=>{const h=harness();assert.equal(await h.request("/jobs"),h.online);assert.deepEqual(h.calls,[["fetch","https://fieldhero.example/jobs"]])});
test("offline navigation falls back to offline workspace",async()=>{const h=harness();h.fail();assert.equal(await h.request("/jobs"),h.fallback);assert.deepEqual(h.calls[1],["match","/offline-workspace.html"])});
test("API calls, writes and other origins bypass service worker",()=>{const h=harness();assert.equal(h.request("/api/offline"),undefined);assert.equal(h.request("/api/offline","POST","cors"),undefined);assert.equal(h.request("https://paystack.com/pay/example"),undefined);assert.equal(h.request("/jobs","POST"),undefined);assert.deepEqual(h.calls,[])});
test("offline workspace script is served from precache",async()=>{const h=harness();h.fail();assert.equal(await h.request("/offline-workspace.js","GET","no-cors"),h.fallback);assert.deepEqual(h.calls,[["match","/offline-workspace.js"]])});

test("retired admin and HQ paths never fall back to private offline workspace",()=>{const h=harness();for(const p of ["/admin","/admin/legacy","/hq","/hq/login","/hq/operations"])assert.equal(h.request(p),undefined);assert.deepEqual(h.calls,[])});
