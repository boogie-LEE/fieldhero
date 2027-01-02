const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),Module=require("node:module");
function loadTypeScript(relative){
 const filename=path.resolve(__dirname,relative);
 let ts;try{ts=require("typescript")}catch(e){if(e.code==="MODULE_NOT_FOUND")return require(filename);throw e}
 const js=ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m=new Module(filename,module);m._compile(js,filename);return m.exports;
}
const {inventoryNumber,stockMovement,stockValue,rejectedStockMovement,packEquivalent,wholeStockUnit}=loadTypeScript("../lib/stock-math.ts");
const {assignmentIssue,scheduleChanged,scheduleRejection}=loadTypeScript("../lib/schedule-safety.ts");
const {isBillingStatus,parseBillingStatus}=loadTypeScript("../lib/billing-response.ts");
const {lineSubtotal,taxOn,plusTax}=loadTypeScript("../lib/record-amounts.ts");
test("crate and fractional stock previews use exact thousandths and cents",()=>{
 assert.deepEqual(stockMovement(48,"-10",210),{ok:true,amount:-10,remaining:38,estimatedCost:2100});
 assert.deepEqual(stockMovement("0.300","-0.100","0.99"),{ok:true,amount:-0.1,remaining:0.2,estimatedCost:0.1});
 assert.equal(stockValue([{quantity:0.5,unit_cost:0.01},{quantity:0.5,unit_cost:0.01}]),0.01);
 assert.equal(stockMovement(2,"-3",1).ok,false);
});
test("stock rejects precision, overflow, blank and invalid input instead of rounding silently",()=>{
 for(const invalid of [""," ","0.0001","1e3","0x20","Infinity","-0.0001","-100000001"])
  assert.equal(stockMovement(100,""+invalid,1).ok,false,invalid);
 for(const invalid of ["-1","0.001","Infinity","1e4","1000000000000"])assert.equal(inventoryNumber(invalid,2),null,invalid);
 assert.equal(inventoryNumber("50.125",3),50.125);
 assert.equal(stockMovement("99999999999.999","0.001",0).ok,false);
 assert.equal(stockValue([{quantity:1,unit_cost:"bad"}]),null);
});
test("explicit stock rollback may be corrected but an uncertain retry keeps its reference",()=>{
 assert.equal(rejectedStockMovement({code:"P0001",message:"Insufficient stock"}),true);
 for(const e of [{code:"P0001",message:"Operation conflict"},{code:"P0001",message:"Unknown"},{code:"503",message:"Insufficient stock"},{message:"Network error"}])assert.equal(rejectedStockMovement(e),false);
});
const worker={id:"e",active:true,working_start:"08:00:00",working_end:"17:00:00"};
const job={id:"one",assigned_employee_id:"e",scheduled_date:"2027-01-04",scheduled_time:"10:00",estimated_hours:2,status:"scheduled"};
test("scheduler checks shift hours, cross-midnight, adjacent jobs, unknown time and employee assignment",()=>{
 assert.equal(assignmentIssue(job,worker,[]),"");
 assert.match(assignmentIssue({...job,scheduled_time:"16:00"},worker,[]),/working hours/);
 assert.match(assignmentIssue({...job,scheduled_time:"23:00"},worker,[]),/working hours/);
 assert.match(assignmentIssue({...job,estimated_hours:0},worker,[]),/duration/);
 assert.match(assignmentIssue(job,{...worker,active:false},[]),/active/);
 assert.match(assignmentIssue(job,worker,[{...job,id:"two",scheduled_time:"11:00"}]),/overlapping/);
 assert.equal(assignmentIssue(job,worker,[{...job,id:"two",scheduled_time:"12:00"}]),"");
 assert.equal(assignmentIssue(job,worker,[{...job,id:"two",scheduled_time:"11:00",status:"completed"}]),"");
 assert.match(assignmentIssue(job,worker,[{...job,id:"two",scheduled_time:null}]),/unknown/);
 assert.equal(scheduleChanged(job,{...job,scheduled_time:"10:00:00",status:"in-progress"}),false);
 assert.equal(scheduleChanged(job,{...job,estimated_hours:3}),true);
 assert.match(scheduleRejection("Employee has approved leave"),/approved leave/);
 assert.equal(scheduleRejection("internal password or database detail"),"");
});
test("billing response must be typed and an inactive workspace cannot report enabled features",()=>{
 const base={status:"active",active:true,pro:true,enterprise:false,plan:"pro",paid_plan:"pro",trial_ends_at:null,period_end:"2027-02-01T00:00:00Z",staff_count:2,employee_limit:15};
 assert.equal(isBillingStatus(base),true);
 const livePilot={status:"trialing",plan:"enterprise",period_end:"2027-01-20T00:00:00Z",trial_ends_at:"2027-01-20T00:00:00Z",active:true,pro:true,enterprise:true,internal_testing:false,staff_count:0};
 assert.deepEqual(parseBillingStatus(livePilot),{...livePilot,paid_plan:null,employee_limit:null});
 assert.equal(parseBillingStatus({...livePilot,active:"true"}),null);
 assert.equal(parseBillingStatus({...base,paid_plan:undefined}),null);
 assert.equal(isBillingStatus({...base,active:false,pro:false,enterprise:false}),true);
 assert.equal(isBillingStatus({...base,internal_testing:true,plan:"enterprise",enterprise:true,employee_limit:null,paid_plan:null}),true);
 for(const bad of [null,[],{...base,active:"false"},{...base,pro:"true"},{...base,active:false},{...base,staff_count:-1},{...base,employee_limit:"15"},{...base,internal_testing:"true"}])assert.equal(isBillingStatus(bad),false);
});
test("documents reject malformed string amounts and keep aggregate tax exact",()=>{
 for(const bad of [""," ","0x10","1e2","2.000000001","NaN"])assert.ok(Number.isNaN(lineSubtotal([{qty:1,rate:bad}])),bad);
 assert.equal(lineSubtotal([{qty:"0.5",rate:"0.01"},{qty:"0.5",rate:"0.01"}]),0.01);
 const sub=lineSubtotal([{qty:"1.25",rate:"199.99"}]);
 assert.equal(sub,249.99);assert.equal(plusTax(sub,taxOn(sub,15)),287.49);
});

test("whole units, precise pack contents and explicit beta rollback",()=>{
 assert.equal(stockMovement(48,"-10",210,true).remaining,38);
 assert.equal(stockMovement(48,"-0.5",210,true).ok,false);
 assert.equal(stockMovement(10,"-0.5",1,false).ok,true);
 assert.equal(packEquivalent("38","24"),"912");assert.equal(packEquivalent("0.123","0.009"),"0.001107");assert.equal(packEquivalent("-0.1","50.125"),"-5.0125");assert.equal(packEquivalent("99999999999.999","9999999.999"),"999999999899990000.000001");
 assert.equal(wholeStockUnit("crates"),true);assert.equal(wholeStockUnit("kg"),false);
 for(const message of ["Check quantity and reason. Stock cannot go below zero.","Use a whole number for this unit.","Invalid job"])assert.equal(rejectedStockMovement({code:"P0001",message}),true);
 for(const message of ["Inactive pilot","Conflicting operation"])assert.equal(rejectedStockMovement({code:"P0001",message}),false);
});
