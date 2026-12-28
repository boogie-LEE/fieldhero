// The local API deliberately reports R20 paid while the fixture invoice shows R0.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
module.exports = async function reportMobile(page,base,fixture,checkDownload=false) {
  assert.equal(base,"http://127.0.0.1:3000");
  assert.equal(fixture,"http://127.0.0.1:54321");
  const invoiceRoute=fixture+"/rest/v1/invoices*";
  const headers={"access-control-allow-origin":base,"access-control-expose-headers":"content-range","content-range":"0-0/1"};
  const reads=[];
  const observe=req=>{
    const url=new URL(req.url());
    if(url.origin===fixture && url.searchParams.has("created_at") && req.method()==="GET") reads.push(url.pathname);
  };
  const csv=page.getByRole("button",{name:"Export CSV",exact:true});
  const update=page.getByRole("button",{name:"Update report",exact:true});
  const mismatch=page.getByText(/report details and totals don’t match/);
  let mode="normal";
  const reference="QA-REPORT-"+"1".repeat(65);
  const intercept=async route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.method()!=="GET" || !url.searchParams.has("created_at")) return route.continue();
    assert.match(url.searchParams.get("business_id")||"",/^eq\./);
    const paid=mode==="changed"?30:20;
    return route.fulfill({headers,json:[{id:"report-invoice",invoice_number:reference,
      created_at:"2026-12-26T22:30:00Z",status:"partial",total:100,amount_paid:paid}]});
  };
  page.on("request",observe);
  try {
    await page.goto(base+"/reports");
    await mismatch.waitFor();
    assert.equal(await csv.isEnabled(),false);
    assert(reads.includes("/rest/v1/invoices"));
    assert(!reads.some(path=>path.endsWith("/jobs")||path.endsWith("/quotes")));
    await page.route(invoiceRoute,intercept);
    await update.click();
    await page.getByText(reference,{exact:true}).first().waitFor({state:"attached"});
    await page.getByText(/27 Dec 2026/).first().waitFor({state:"attached"});
    assert(await csv.isEnabled());
    assert(await page.locator("article").filter({hasText:reference}).evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    mode="changed";
    await csv.click();
    await mismatch.waitFor();
    assert.equal(await csv.isEnabled(),false);
    if(checkDownload){
      mode="normal";
      await update.click();
      await page.getByText(reference,{exact:true}).first().waitFor({state:"attached"});
      const [download]=await Promise.all([page.waitForEvent("download",{timeout:15000}),csv.click()]);
      const content=await fs.readFile(await download.path(),"utf8");
      assert(content.includes(reference));
      assert(content.includes('"100.00","20.00","80.00"'));
      assert(content.includes("QA-QUOTE-001"));
      assert(content.includes("Fictional Navigation Job"));
      await download.delete();
    }
    console.log("Report mismatch, deferred details, South African date and export refresh passed.");
  } finally {
    page.off("request",observe);
    await page.unroute(invoiceRoute,intercept);
  }
};
