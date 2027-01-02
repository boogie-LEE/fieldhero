const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module");
const filename=path.resolve(__dirname,"../lib/leave-calendar.ts");
let model;try{const ts=require("typescript"),m=new Module(filename,module);m._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);model=m.exports}catch(e){if(e.code!=="MODULE_NOT_FOUND")throw e;model=require(filename)}
const {todaySast,monthCells,daysBetween,alternativeEnd,leaveReviewer,requestDateIssue,approvedAwayCounts}=model;
test("SAST date at midnight and month calendar alignment including leap years",()=>{
 assert.equal(todaySast(new Date("2026-12-31T22:10:00Z")),"2027-01-01");
 const january=monthCells("2027-01");assert.equal(january.filter(Boolean).length,31);assert.deepEqual(january.slice(0,5),[null,null,null,null,"2027-01-01"]);
 assert.equal(monthCells("2028-02").filter(Boolean).length,29);
 assert.deepEqual(monthCells("bad"),[]);
});
test("single-day and alternate dates keep duration across months",()=>{
 assert.equal(daysBetween("2027-01-12","2027-01-12"),0);
 assert.equal(alternativeEnd("2027-01-12","2027-01-12","2027-01-14"),"2027-01-14");
 assert.equal(alternativeEnd("2027-01-01","2027-01-03","2027-01-30"),"2027-02-01");
 assert.equal(alternativeEnd("2027-01-01","2027-01-03","2027-02-30"),"");
 assert.equal(requestDateIssue("2027-01-12","2027-01-12"),"");
 assert.match(requestDateIssue("2027-01-12","2027-01-11"),/valid/);
});
test("only owner and manager are permitted in review UI; draft SQL enforces the same roles and private events",()=>{
 for(const role of ["owner","manager"])assert.equal(leaveReviewer(role),true);
 for(const role of ["admin","employee","cashier","anonymous",""])assert.equal(leaveReviewer(role),false);
 const sql=fs.readFileSync(path.resolve(__dirname,"../docs/leave-draft/leave-review-v2.sql"),"utf8");
 for(const phrase of ["m.role in ('owner','manager')","requested_by<>auth.uid()","original_start_date=case","pg_advisory_xact_lock","recipient_id=(select auth.uid())","enable row level security","revoke all on public.leave_update_events","alter publication supabase_realtime add table public.leave_update_events"])assert(sql.includes(phrase),phrase);
 assert.doesNotMatch(sql,/grant\s+(insert|update|delete|all)\s+on\s+public\.leave_update_events/i);
});

test("approved leave calendar counts match direct filtering at month boundaries and scale",()=>{
 const cells=monthCells("2027-01");
 const rows=[
  {status:"approved",start_date:"2026-12-30",end_date:"2027-01-04"},
  {status:"approved",start_date:"2027-01-04",end_date:"2027-02-04"},
  {status:"pending",start_date:"2027-01-01",end_date:"2027-01-31"},
  {status:"rejected",start_date:"2027-01-03",end_date:"2027-01-05"},
  {status:"approved",start_date:"2027-01-25",end_date:"2027-01-20"},
  ...Array.from({length:500},(_,i)=>({status:i%3===0?"approved":"pending",start_date:"2027-01-"+String(i%28+1).padStart(2,"0"),end_date:"2027-01-31"}))
 ];
 const actual=approvedAwayCounts(cells,rows);
 for(const d of cells.filter(Boolean))assert.equal(actual[d],rows.filter(x=>x.status==="approved"&&x.start_date<=d&&x.end_date>=d).length,d);
 assert.deepEqual(approvedAwayCounts([],rows),{});
 assert.equal(approvedAwayCounts(monthCells("2028-02"),[{status:"approved",start_date:"2028-02-29",end_date:"2028-03-01"}])["2028-02-29"],1);
});
