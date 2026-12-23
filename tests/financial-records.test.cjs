const assert = require("node:assert/strict");
const {test} = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function load(name) {
  const source = fs.readFileSync(path.join(__dirname,"../lib/"+name+".ts"),"utf8");
  const js = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
  const exports = {};
  const local = specifier => {
    if(specifier==="pdf-lib")return require(specifier);
    assert.match(specifier,/^@\/lib\/[a-z-]+$/);
    return load(specifier.slice(6));
  };
  new Function("exports","require",js.outputText)(exports,local);
  return exports;
}
const {calendarDate, insertFinancialRecord} = load("financial-record");
const draft = {id:"draft-id", business_id:"business-a", user_id:"user-one", tax:15, total:115,
  line_items:[{description:"Fictional repair",qty:1,rate:100}], paid_at:"2026-12-23T11:00:00.000Z", notes:null};
const lost = {status:503,error:{message:"Unavailable"}};
const conflict = {status:409,error:{code:"23505"}};

function fake(response,check) {
  const calls = {writes:0, reads:0, scope:{}};
  const db = {
    from(table){assert.equal(table,"invoices");return this},
    insert(row){calls.writes++;assert.deepEqual(row,draft);return this},
    select(){return this},
    eq(key,value){calls.scope[key]=value;return this},
    async single(){if(response instanceof Error) throw response;return response},
    async maybeSingle(){calls.reads++;if(check instanceof Error)throw check;return check}
  };
  return {calls,save:()=>insertFinancialRecord(db,"invoices",draft)};
}

test("invoice dates use the local calendar across midnight, month and year boundaries",()=>{
  const previous = process.env.TZ;
  try {
    process.env.TZ="Africa/Johannesburg";
    const midnight = new Date("2026-12-22T22:05:00Z");
    assert.equal(calendarDate(midnight),"2026-12-23");
    assert.equal(calendarDate(midnight,14),"2027-01-06");
    assert.equal(calendarDate(new Date("2024-02-14T22:15:00Z"),14),"2024-02-29");
  } finally {
    if(previous===undefined)delete process.env.TZ;
    else process.env.TZ=previous;
  }
});
test("confirmed creations need only one request",async()=>{
  const {save,calls}=fake({data:draft,status:201});
  assert.deepEqual(await save(),draft);
  assert.deepEqual(calls,{writes:1,reads:0,scope:{}});
});
test("ambiguous responses recover the exact record with three scoped filters and no automatic replay",async()=>{
  const stored = {...draft,created_at:"2026-12-23",paid_at:"2026-12-23T13:00:00+02:00",
    line_items:[{rate:100,qty:1,description:"Fictional repair"}]};
  for(const response of [new Error("Disconnected"),lost,conflict,{status:0,error:{}},{data:null,status:201}]) {
    const {save,calls} = fake(response,{data:stored});
    assert.equal(await save(),stored);
    assert.deepEqual(calls,{writes:1,reads:1,scope:{business_id:"business-a",user_id:"user-one",id:"draft-id"}});
  }
});
test("unavailable checks and conflicts cannot show success or overwrite an edit",async()=>{
  for(const change of [{business_id:"other"},{user_id:"other"},{id:"other"},{tax:0},{total:110},
    {line_items:[{...draft.line_items[0],description:"Other"}]},{paid_at:null},{notes:"new"}]){
    const {save,calls} = fake(conflict,{data:{...draft,...change}});
    await assert.rejects(save,/different version/);
    assert.equal(calls.writes,1);
  }
  for(const check of [new Error("Disconnected"),lost,{data:null}]){
    await assert.rejects(fake(lost,check).save,/Save unconfirmed/);
  }
  await assert.rejects(fake(conflict,{data:null}).save,/reference/);
});
test("permission denials fail without a recovery query",async()=>{
  const {save,calls}=fake({status:403,error:{code:"42501"}},{data:draft});
  await assert.rejects(save,/Save rejected/);
  assert.deepEqual(calls,{writes:1,reads:0,scope:{}});
});

test("list formatting preserves local currency and dates when alternating businesses",()=>{
  const {money,formatDate}=load("utils");
  for(const currency of ["ZAR","USD","EUR","ZAR","GBP","ZAR"]){
    const expected = new Intl.NumberFormat("en-ZA",{style:"currency",currency,maximumFractionDigits:2});
    for(const amount of [0,123.45,1234567.89]) assert.equal(money(amount,currency),expected.format(amount));
  }
  assert.equal(money(199,"invalid"),money(199,"ZAR"));
  assert.equal(formatDate("2027-01-06"),new Date(2027,0,6).toLocaleDateString("en-ZA",{day:"2-digit",month:"short",year:"numeric"}));
  assert.equal(formatDate("invalid"),"—");
  assert.equal(formatDate(null),"—");
});

test("document lines reconcile exactly to stored subtotals without masking unrelated discrepancies",()=>{
  const {documentAmounts}=load("record-amounts");
  const half={qty:0.5,rate:0.01};
  assert.deepEqual(documentAmounts([{qty:1.005,rate:1}],1.01),{amounts:[1.01],adjustment:0});
  assert.deepEqual(documentAmounts([half,half],0.01),{amounts:[0.01,0.01],adjustment:-0.01});
  assert.deepEqual(documentAmounts([{qty:0.3,rate:0.01},{qty:0.3,rate:0.01}],0.01),{amounts:[0,0],adjustment:0.01});
  assert.equal(documentAmounts([half,half],10).adjustment,0);
});
test("printed and downloadable documents retain the same rounding and full reference",async()=>{
  const {printDocument}=load("print-document");
  const {buildDocumentPDF}=load("download-pdf");
  const item = {description:"Fictional parts",qty:0.5,rate:0.01};
  const input = {title:"Invoice",reference:"QA12345".repeat(20),business:"Fictional repairs",customer:"Fictional client",
    currency:"ZAR",items:[item,item],subtotal:0.01,total:0.01,tax:0};
  const cells=[];
  const node=()=>({append(e){if(e.textContent)cells.push(e.textContent)},insertRow:node,replaceChildren(){}});
  const popup={document:{body:node(),head:node(),createElement:node},focus(){}};
  assert.equal(printDocument(input,popup),true);
  assert(cells.includes("Rounding"));
  assert(cells.includes("Invoice "+input.reference));
  assert(cells.includes(load("utils").money(-0.01,"ZAR")));
  const {PDFDocument, decodePDFRawStream}=require("pdf-lib");
  const pdf=await PDFDocument.load(await buildDocumentPDF(input));
  const stream=pdf.getPage(0).node.Contents().lookup(0);
  const content=Buffer.from(decodePDFRawStream(stream).decode()).toString();
  const printed=[...content.matchAll(/<([A-Fa-f0-9]+)> Tj/g)].map(m=>Buffer.from(m[1],"hex").toString()).join("");
  assert(printed.includes(input.reference));
  assert(printed.includes("RoundingZAR -0.01"));
  assert(printed.includes("TotalZAR 0.01"));
});
