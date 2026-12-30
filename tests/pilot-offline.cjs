// Run with node --test tests/pilot-offline.cjs from the project root.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = file => fs.readFileSync(file, "utf8");
const stock = vm.runInNewContext(read("public/offline-stock.js") + "\nOfflineStock");
const initial = {
  register: {products: [{id:"a",rev:0,sealed:48,size:24,loose:0},{id:"b",rev:3,sealed:2,size:50,loose:0}]}
};
const movement = (kind,rev,packs,singles) => ({
  kind:"register",operation:{kind,lines:[{item:"a",rev,packs,singles}]}
});
test("A case sale followed by staff use opens only one case",()=>{
 const sold=stock.advance(initial,movement("sale",0,10,0));
 const used=stock.advance(sold,movement("withdraw",1,0,3));
 const i=used.register.products[0];
 assert.equal(i.sealed,37);
 assert.equal(i.loose,21);
 assert.equal(i.sealed*i.size+i.loose,909);
 assert.equal(i.rev,2);
 assert.equal(used.register.products[1],initial.register.products[1]);
 assert.equal(initial.register.products[0].sealed,48);
});
test("An acknowledged retry cannot decrement an already refreshed snapshot twice",()=>{
 const sale=movement("sale",0,10,0);
 const fresh=stock.advance(initial,sale);
 assert.equal(stock.advance(fresh,sale).register.products[0].sealed,38);
 assert.equal(stock.advance(initial,{kind:"quote"}),initial);
});
test("Opening, purchasing, counting and writing off units match the server arithmetic",()=>{
 const opened=stock.advance(initial,movement("open",0,1,0));
 const bought=stock.advance(opened,movement("buy",1,1,1));
 const counted=stock.advance(bought,movement("count",2,38,4));
 const damaged=stock.advance(counted,movement("waste",3,0,6));
 assert.equal(opened.register.products[0].loose,24);
 assert.equal(bought.register.products[0].sealed,48);
 assert.equal(damaged.register.products[0].sealed,37);
 assert.equal(damaged.register.products[0].loose,22);
 assert.throws(()=>stock.advance(initial,movement("sale",0,49,0)),/Insufficient/);
 assert.throws(()=>stock.advance(initial,movement("sale",0,1.01,0)),/whole/);
});
test("The offline install includes only public resources and both language variants",()=>{
 const sw=read("public/sw.js");
 const files=JSON.parse(sw.match(/const FILES=(\[[^;]+\])/)[1]);
 const words=JSON.parse(read("public/pilot-copy.json"));
 for(const file of ["/offline-stock.js","/offline-workspace.js","/pilot-copy.json","/offline-workspace.html"]){
   assert(files.includes(file));
   for(const source of ["lib/pilot-routes.ts","lib/supabase/middleware.ts"])assert(read(source).includes('"'+file+'"'));
 }
 assert(!files.some(p=>p.startsWith("/api/")||p.includes("inventory")||p.includes("pilot-pass")));
 for(const word of ["Stock","Sell","Team","Events","Results","Alerts","Save stock draft","Review change","Record sale","Record employee use","Hire a contractor","Cash","Accountant CSV","Save product"]){
  assert(words[word]?.every(v=>v.length>0)&&words[word].length===2,word);
 }
});
