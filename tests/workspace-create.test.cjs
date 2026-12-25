const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const source=fs.readFileSync(path.resolve(__dirname,"../lib/workspace-create.ts"),"utf8");
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
const mod={};
new Function("exports",js.outputText)(mod);
const {createWorkspaceRows}=mod;
const who={user_id:"owner",business_id:"alpha"};
const person={...who,id:"a",name:"Fictional hire",working_start:"08:00",working_end:"17:00"};
const series=["2027-01-31","2027-02-28","2027-03-31"].map((date,i)=>({
  ...who,id:"slot"+i,title:"Repair",scheduled_date:date,assigned_employee_id:null,auto_invoice:false
}));
const ids=series.map(r=>r.id);
const lost={status:503,error:{message:"Unavailable"}};
function api(write,read){
  const calls={writes:[],reads:[]};
  const db={from(table){
    const filter={table};
    return {
      insert(rows){calls.writes.push(rows);return {select:write}},
      select(){return this},
      eq(k,v){filter[k]=v;return this},
      in(k,v){filter[k]=v;calls.reads.push(filter);return read()}
    }
  }};
  return {db,calls};
}
test("successful one-off creates need only one request",async()=>{
  for(const table of ["employees","customers","jobs"]){
    const {db,calls}=api(()=>({data:[person]}));
    assert.deepEqual(await createWorkspaceRows(db,table,[person],["a"],false),[person]);
    assert.deepEqual(calls,{writes:[person],reads:[]});
  }
});
test("an employee saved into the last seat is found before retrying, including SQL time formatting",async()=>{
  const stored={...person,working_start:"08:00:00",working_end:"17:00:00",created_at:"2026-12-25"};
  const {db,calls}=api(()=>lost,()=>calls.reads.length===1?lost:{data:[stored]});
  await assert.rejects(createWorkspaceRows(db,"employees",[person],["a"],false),/unconfirmed/);
  assert.deepEqual(await createWorkspaceRows(db,"employees",[person],["a"],true),[stored]);
  assert.equal(calls.writes.length,1);
  assert.deepEqual(calls.reads,Array(2).fill({table:"employees",...who,id:["a"]}));
});
test("recovery confirms all matching dates in draft order even if the database order differs",async()=>{
  for(const write of [()=>lost,()=>{throw Error("offline")},()=>({data:[series[0]]}),()=>({status:409,error:{code:"23505"}})]){
    const {db,calls}=api(write,()=>({data:[...series].reverse()}));
    assert.deepEqual(await createWorkspaceRows(db,"jobs",series,ids,false),series);
    assert.deepEqual(calls,{writes:[series],reads:[{table:"jobs",...who,id:ids}]});
  }
});
test("an incomplete, edited or differently scoped result never confirms a series",async()=>{
  for(const alteration of [{assigned_employee_id:"other"},{business_id:"beta"},{user_id:"other"},{title:"Changed"},{scheduled_date:"2027-02-01"},{auto_invoice:true},{id:"other"}]){
    const changed=[{...series[0],...alteration},...series.slice(1)];
    const {db,calls}=api(()=>lost,()=>({data:changed}));
    await assert.rejects(createWorkspaceRows(db,"jobs",series,ids,true),/different version/);
    assert.equal(calls.writes.length,0);
  }
  for(const [requested,stored] of [[series,series.slice(0,1)],[series.slice(0,1),series]]){
    const {db,calls}=api(()=>lost,()=>({data:stored}));
    await assert.rejects(createWorkspaceRows(db,"jobs",requested,ids,true),/different version/);
    assert.equal(calls.writes.length,0);
  }
});
test("a retry requires a confirmed empty result before writing",async()=>{
  const {db,calls}=api(()=>({data:series}),()=>({data:[]}));
  await createWorkspaceRows(db,"jobs",series,ids,true);
  assert.equal(calls.writes.length,1);
  for(const outage of [()=>lost,()=>{throw Error("offline")},()=>({data:null})]){
    const bad=api(()=>({data:series}),outage);
    await assert.rejects(createWorkspaceRows(bad.db,"jobs",series,ids,true),/unconfirmed/);
    assert.equal(bad.calls.writes.length,0);
  }
});
test("reject mixed tenants, duplicate slots and oversize batches before sending anything",async()=>{
  for(const [rows,keys] of [[[person,{...person,id:"b",business_id:"beta"}],["a","b"]],[[person,person],["a","a"]],[series,Array.from({length:13},(_,i)=>"slot"+i)],[[],[]]]){
    const {db,calls}=api(()=>lost,()=>lost);
    await assert.rejects(createWorkspaceRows(db,"jobs",rows,keys,false),/workspace/);
    assert.deepEqual(calls,{writes:[],reads:[]});
  }
});
test("a permission denial is final and does not expose internal errors",async()=>{
  const {db,calls}=api(()=>({status:403,error:{message:"Internal detail"}}));
  await assert.rejects(createWorkspaceRows(db,"customers",[person],["a"],false),/^Error: Save rejected\. Check the customer details and your permissions\.$/);
  assert.equal(calls.reads.length,0);
});
