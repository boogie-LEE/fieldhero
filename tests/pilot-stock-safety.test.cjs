const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),Module=require("node:module");
function loadTypeScript(relative){
 const filename=path.resolve(__dirname,relative);
 let ts;try{ts=require("typescript")}catch(e){if(e.code==="MODULE_NOT_FOUND")return require(filename);throw e}
 const js=ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m=new Module(filename,module);m._compile(js,filename);return m.exports;
}
const {packPreview,packedCount,wholeStockCount,shiftPreview}=loadTypeScript("../lib/pack-stock.ts");
const blackLabel={sealed:48,loose:0,size:24,value:1440000};
test("club: withdraw ten crates without confusing packs and bottles",()=>{
 assert.deepEqual(packPreview(blackLabel,"withdraw","10","0"),{ok:true,sealed:38,loose:0,remaining:912,change:-240,opened:0,costChange:-300000});
});
test("open crate, then sell loose bottles without losing units",()=>{
 assert.deepEqual(packPreview(blackLabel,"open",1,0),{ok:true,sealed:47,loose:24,remaining:1152,change:0,opened:1,costChange:0});
 const sale=packPreview(blackLabel,"sale",1,6);
 assert.equal(sale.ok,true);assert.equal(sale.remaining,1122);assert.equal(sale.sealed,46);assert.equal(sale.loose,18);assert.equal(sale.opened,1);
 assert.equal(packPreview(blackLabel,"withdraw",49,0).ok,false);
});
test("poultry: bags of feed and loose kg must reconcile, physical stocktake may be zero",()=>{
 const feed={sealed:20,loose:5,size:50,value:201000};
 const used=packPreview(feed,"withdraw",2,10);
 assert.equal(used.ok,true);assert.equal(used.remaining,895);assert.equal(used.sealed,17);assert.equal(used.loose,45);
 const count=packPreview(feed,"count",0,0);assert.equal(count.remaining,0);assert.equal(count.costChange,-201000);
 assert.equal(packPreview(feed,"buy",1,0).remaining,1055);
 for(const v of ["1.5","-1","1e3","",1000000001])assert.equal(wholeStockCount(v),null);
 assert.deepEqual(packedCount(-25,24),{negative:true,packs:1,loose:1});
});
test("shift review calculates SAST time and estimated base wage and flags overlap",()=>{
 const ok=shiftPreview("2027-01-05T18:00","2027-01-06T02:00","staff",[],50.5);
 assert.deepEqual(ok,{ok:true,minutes:480,wage:40400});
 const existing=[{emp:"staff",kind:"shift",request:{start:"2027-01-05T19:00:00+02:00",end:"2027-01-05T21:00:00+02:00"}}];
 assert.match(shiftPreview("2027-01-05T18:00","2027-01-06T02:00","staff",existing,50).message,/overlapping/);
 assert.equal(shiftPreview("2027-01-05T18:00","2027-01-05T17:00","staff",[],50).ok,false);
 assert.equal(shiftPreview("2027-02-30T18:00","2027-03-03T02:00","staff",[],50).ok,false);
});
