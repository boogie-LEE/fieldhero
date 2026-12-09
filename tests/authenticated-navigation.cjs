// Run only against CI's local application and fictional local API.
const {chromium}=require("playwright");const assert=require("node:assert/strict");
const base="http://127.0.0.1:3000",fixture="http://127.0.0.1:54321";
const counts=async()=>fetch(fixture+"/__counts").then(r=>r.json());
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:"block",reducedMotion:"reduce"});
 await page.goto(base+"/login");
 await page.getByLabel("Email",{exact:true}).fill("owner@example.invalid");await page.getByLabel("Password",{exact:true}).fill("fictional-ci-password");
 await page.getByRole("button",{name:"Sign in",exact:true}).click();
 await page.waitForURL("**/dashboard",{timeout:30000});await page.getByText("Fictional Navigation Job",{exact:true}).waitFor({timeout:30000});
 assert.equal(await page.locator("#fh-sidebar").count(),1);
 await page.evaluate(()=>{window.__fhNavSentinel=document.querySelector("#fh-sidebar");});
 const before=await counts();
 const results=[];
 for(const [route,label,record] of [["/jobs","Jobs","Fictional Navigation Job"],["/customers","Customers","Fictional Navigation Customer"],["/quotes","Quotes","QA-QUOTE-001"],["/invoices","Invoices","QA-INVOICE-001"],["/dashboard","Dashboard","Fictional Navigation Job"]]){
   const start=Date.now();await page.locator("#fh-sidebar").getByRole("link",{name:label,exact:true}).click();
   await page.waitForURL("**"+route);await page.getByText(record,{exact:true}).first().waitFor({timeout:15000});
   assert.equal(await page.locator("#fh-sidebar").count(),1);
   assert(await page.evaluate(()=>window.__fhNavSentinel===document.querySelector("#fh-sidebar")),"Workspace shell remounted at "+route);
   results.push({route,fixtureNavigationMs:Date.now()-start});
 }
 const after=await counts();
 for(const key of ["/rest/v1/business_members","/rest/v1/rpc/workspace_billing_status"])assert.equal(after[key],before[key],"Repeated workspace setup: "+key);
 console.log("Fictional authenticated navigation: shell persisted; no additional membership or billing RPC across five transitions.",JSON.stringify(results));
 await page.locator("#fh-sidebar").getByRole("link",{name:"Search records",exact:true}).click();
 await page.getByLabel("Search records",{exact:true}).fill("Fictional Navigation Job");
 await page.getByRole("link",{name:/Fictional Navigation Job/}).click();
 await page.waitForURL("**/jobs?job=*");await page.getByText("Fictional Navigation Job",{exact:true}).first().waitFor();
 await page.locator("#fh-sidebar").getByRole("link",{name:"Customers",exact:true}).click();await page.getByText("Fictional Navigation Customer",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Add customer",exact:true}).click();await page.getByLabel("Name *",{exact:true}).fill("Fictional unsaved customer");await page.getByRole("button",{name:"Keep draft & close",exact:true}).click();
 await page.locator("#fh-sidebar").getByRole("link",{name:"Dashboard",exact:true}).click();await page.getByText("Fictional Navigation Job",{exact:true}).waitFor();
 await page.locator("#fh-sidebar").getByRole("link",{name:"Customers",exact:true}).click();await page.getByText("Fictional Navigation Customer",{exact:true}).waitFor();await page.getByRole("button",{name:"Add customer",exact:true}).click();assert.equal(await page.getByLabel("Name *",{exact:true}).inputValue(),"Fictional unsaved customer");await page.getByRole("button",{name:"Discard draft",exact:true}).click();await page.getByRole("button",{name:"Add customer",exact:true}).click();assert.equal(await page.getByLabel("Name *",{exact:true}).inputValue(),"");await page.getByRole("button",{name:"Discard draft",exact:true}).click();
 await page.context().setOffline(true);await page.getByText("You\x27re offline. New records and changes may not save.",{exact:false}).waitFor();await page.context().setOffline(false);
 console.log("Fictional record search, targeted job link, session draft restoration/discard and offline indicator passed.");
 await page.locator("#fh-sidebar").getByRole("button",{name:"Sign out",exact:true}).click();
 await page.waitForURL("**/login",{timeout:15000});assert.equal(await page.locator("#fh-sidebar").count(),0);
 await page.getByLabel("Email",{exact:true}).fill("staff@example.invalid");await page.getByLabel("Password",{exact:true}).fill("fictional-ci-password");
 await page.getByRole("button",{name:"Sign in",exact:true}).click();await page.waitForURL("**/dashboard",{timeout:15000});
 await page.getByText("No jobs yet.",{exact:true}).waitFor({timeout:15000});
 assert.equal(await page.getByText("Fictional Navigation Job",{exact:true}).count(),0);
 assert.equal(await page.locator("#fh-sidebar").getByRole("link",{name:"Invoices",exact:true}).count(),0);
 await page.locator("#fh-sidebar").getByRole("link",{name:"Search records",exact:true}).click();await page.getByLabel("Search records",{exact:true}).fill("QA-INVOICE");await page.getByText("No matching records.",{exact:true}).waitFor();assert.equal(await page.getByRole("link",{name:/QA-INVOICE-001/}).count(),0);
 console.log("Fictional sign-out/account change: previous owner job not visible and staff finance navigation hidden.");
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
