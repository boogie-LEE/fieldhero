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
 const pixel=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64");
 await page.route(fixture+"/storage/v1/object/sign/job-photos/**",route=>route.request().method()==="GET"?route.fulfill({contentType:"image/png",body:pixel}):route.continue());
 const photos=page.getByRole("button",{name:"View / upload job photos",exact:true}).first();
 await photos.click();
 for(const slot of ["Before","After"]){
   const picker=page.getByLabel(slot+" image file",{exact:true}).first();
   assert.equal(await picker.getAttribute("capture"),null);
   await picker.setInputFiles({name:slot+".png",mimeType:"image/png",buffer:pixel});
   await page.getByText(slot+" photo uploaded",{exact:true}).waitFor({timeout:10000});
 }
 await page.reload();await photos.click();
 for(const slot of ["Before","After"]){
   const img=page.getByAltText(slot,{exact:true}).first();
   await img.waitFor();
   assert((await img.getAttribute("src")).includes("/"+slot.toLowerCase()+"-"));
 }
 console.log("Fictional before and after photo uploads persisted across reload and renewed signed URLs.");
 await page.locator("#fh-sidebar").getByRole("link",{name:"Customers",exact:true}).click();await page.getByText("Fictional Navigation Customer",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Add customer",exact:true}).click();await page.getByLabel("Name *",{exact:true}).fill("Fictional unsaved customer");await page.getByRole("button",{name:"Keep draft & close",exact:true}).click();
 await page.locator("#fh-sidebar").getByRole("link",{name:"Dashboard",exact:true}).click();await page.getByText("Fictional Navigation Job",{exact:true}).waitFor();
 await page.locator("#fh-sidebar").getByRole("link",{name:"Customers",exact:true}).click();await page.getByText("Fictional Navigation Customer",{exact:true}).waitFor();await page.getByRole("button",{name:"Add customer",exact:true}).click();assert.equal(await page.getByLabel("Name *",{exact:true}).inputValue(),"Fictional unsaved customer");await page.getByRole("button",{name:"Discard draft",exact:true}).click();await page.getByRole("button",{name:"Add customer",exact:true}).click();assert.equal(await page.getByLabel("Name *",{exact:true}).inputValue(),"");await page.getByRole("button",{name:"Discard draft",exact:true}).click();
 for(const kind of ["customer","employee"]){
   const url=base+"/"+kind+"s",name="Fixture new "+kind;
   await page.goto(url);
   const button=label=>page.getByRole("button",{name:label,exact:true});
   await button("Add "+kind).first().click();
   const input=page.getByLabel("Name *",{exact:true});
   await input.fill(name);
   await button(kind==="customer"?"Add customer":"Save").last().click();
   await button("Edit "+name).click();
   const save=button(kind==="customer"?"Save changes":"Save");
   await input.fill(name+" missing");
   await save.click();
   await page.getByText(kind==="customer"?/Could not confirm the save/:/Employee changed or access unavailable/).first().waitFor();
   assert.equal(await input.inputValue(),name+" missing");
   await input.fill(name+" edited");
   await save.click();
   await button("Edit "+name+" edited").waitFor();
   await page.reload();
   await button("Edit "+name+" edited").waitFor();
   console.log(kind+" create, zero-row rejection, edit and reload passed.");
 }
 await page.context().setOffline(true);await page.getByText("You\x27re offline. New records and changes may not save.",{exact:false}).waitFor();await page.context().setOffline(false);
 console.log("Fictional record search, targeted job link, session draft restoration/discard and offline indicator passed.");
 await page.locator("#fh-sidebar").getByRole("link",{name:"Jobs",exact:true}).click();await page.getByText("Fictional Navigation Job",{exact:true}).first().waitFor();
 await page.getByRole("button",{name:"New job",exact:true}).first().click();
 const dialog=page.getByRole("dialog",{name:"New job"});await dialog.getByLabel("Title *",{exact:true}).fill("Fictional repeat preview");await dialog.getByLabel("Date",{exact:true}).fill("2027-01-31");await dialog.getByLabel("Repeat frequency").selectOption("monthly");await dialog.getByLabel("Number of jobs",{exact:true}).fill("2");await dialog.getByText(/2027-01-31 · 2027-02-28/).waitFor();
 await page.context().setOffline(true);await dialog.getByText(/Offline: keep this draft/).waitFor();assert(await dialog.getByRole("button",{name:"Save",exact:true}).isDisabled());await page.context().setOffline(false);await page.waitForFunction(()=>navigator.onLine);await page.waitForFunction(()=>!Array.from(document.querySelectorAll('[role="dialog"] button')).find(x=>x.textContent==="Save")?.disabled);
 page.once("dialog",d=>d.accept());await dialog.getByRole("button",{name:"Save",exact:true}).click();await page.getByText("2 scheduled jobs created",{exact:true}).waitFor();assert.equal(await page.getByText("Fictional repeat preview",{exact:true}).count(),2);
 console.log("Fictional repeat job series, month-end preview, offline save gate and bulk insert passed.");
 // A direct record link must not load every invoice or quote before the target.
 for(const [kind,prefix,number] of [["quote","6","QA-QUOTE-001"],["invoice","7","QA-INVOICE-001"]]){
   const id=prefix+"0000000-0000-4000-8000-000000000001";
   const reads=[];
   const observe=req=>{
     const url=new URL(req.url());
     if(req.method()==="GET" && url.pathname==="/rest/v1/"+kind+"s" && url.searchParams.get("select")==="*")reads.push(url.searchParams.get("id"));
   };
   page.on("request",observe);
   await page.goto(base+"/"+kind+"s?"+kind+"="+id);
   await page.getByText(number,{exact:true}).waitFor();
   page.off("request",observe);
   assert.deepEqual(reads,["eq."+id],"Expected one filtered "+kind+" read");
   console.log(kind+" deep link fetched only the selected record.");
 }
 await page.goto(base+"/invoices");await page.getByText("QA-INVOICE-001",{exact:true}).waitFor();
 page.once("dialog",d=>d.accept());await page.getByRole("button",{name:"Paid",exact:true}).click();
 await page.getByText("Invoice changed or access unavailable. Refresh and try again.",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Paid",exact:true}).waitFor();assert.equal(await page.getByText("Marked as paid",{exact:true}).count(),0);
 console.log("Zero-row invoice write cannot report payment success.");
 await page.getByRole("button",{name:"New invoice",exact:true}).first().click();
 const invoiceDialog=page.getByRole("dialog",{name:"New invoice"});
 await invoiceDialog.getByLabel("Description for line 1").waitFor();
 for(const width of [320,375,390]){
   await page.setViewportSize({width,height:720});
   const [desc,qty,rate,remove]=await Promise.all(["Description","Quantity","Rate","Remove"].map(name=>invoiceDialog.getByLabel(name+(name==="Remove"?" line 1":" for line 1"),{exact:true}).boundingBox()));
   assert(desc.y+desc.height<=qty.y && Math.abs(desc.x-qty.x)<2 && Math.abs(desc.x+desc.width-remove.x-remove.width)<2,"Invoice description needs a full row at "+width);
   assert(Math.abs(qty.width-rate.width)<2 && Math.abs(qty.y-rate.y)<2);
 }
 await invoiceDialog.getByRole("button",{name:"Discard draft",exact:true}).click();
 console.log("Invoice layout passed at 320, 375 and 390px.");
 await page.setViewportSize({width:320,height:720});await page.goto(base+"/quotes");await page.getByText("QA-QUOTE-001",{exact:true}).waitFor();
 await page.getByRole("button",{name:"New quote",exact:true}).click();
 const quoteDialog=page.getByRole("dialog",{name:"New quote"});
 const description=quoteDialog.getByLabel("Description for line 1",{exact:true});
 assert((await description.boundingBox()).width>=180,"Mobile line description must have usable width");
 assert((await quoteDialog.getByRole("button",{name:"Remove line 1"}).boundingBox()).width>=44,"Mobile remove target too small");
 assert(await quoteDialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Quote modal overflows at 320px");
 await quoteDialog.getByRole("button",{name:"Discard draft",exact:true}).click();
 await page.setViewportSize({width:1440,height:900});
 console.log("320px quotation line editor passes input-width and overflow checks.");
 await fetch(fixture+"/__auth_outage?enabled=1",{method:"POST"});
 try{const response=await page.request.get(base+"/api/offline",{timeout:30000});assert.equal(response.status(),503,"Auth outage must fail closed instead of reporting signed out");}finally{await fetch(fixture+"/__auth_outage?enabled=0",{method:"POST"});}
 console.log("Authentication outage fails closed with retryable 503.");
 await page.goto(base+"/reports");await page.getByRole("heading",{name:"All-time payment reconciliation"}).waitFor({timeout:15000});
 await page.getByText(/1 invoice\(s\) differ/).waitFor();
 const updateReport=page.getByRole("button",{name:"Update report",exact:true});
 await updateReport.waitFor();
 // Simulate content-box native date controls, where padding adds to the declared width.
 const dateStyle=await page.addStyleTag({content:'input[type="date"]{box-sizing:content-box!important}'});
 for(const width of [320,375,390]){
   await page.setViewportSize({width,height:720});
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
   const boxes=await page.locator(".report-date-field").evaluateAll(fields=>fields.map(field=>{
     const outer=field.getBoundingClientRect(),inner=field.querySelector("input").getBoundingClientRect();
     return {x:outer.x,width:outer.width,height:outer.height,inner:inner.toJSON(),inside:inner.left>=outer.left && inner.right<=outer.right && inner.top>=outer.top && inner.bottom<=outer.bottom};
   }));
   assert.equal(boxes.length,2);
   const [from,to,update]=await Promise.all([page.locator("#report-from"),page.locator("#report-to"),updateReport].map(el=>el.boundingBox()));
   for(const date of boxes)assert(date.inside && date.height===44 && Math.abs(date.x-update.x)<1 && Math.abs(date.width-update.width)<1,"Report date frame overflow at "+JSON.stringify({width,date,update}));
   for(const date of [from,to])assert(Math.abs(date.x-update.x)<2 && Math.abs(date.width-update.width)<=2 && date.x+date.width<=width,"Uneven date edges at "+width);
   assert(from.y+from.height<to.y && to.y+to.height<update.y && from.height===to.height);
 }
 await dateStyle.evaluate(el=>el.remove());
 await require("./report-mobile.cjs")(page,base,fixture,true);
 console.log("Report date alignment passed at 320, 375 and 390px.");
 await page.setViewportSize({width:1440,height:900});
 assert(await page.getByRole("navigation",{name:"Related workspace tools"}).getByRole("link",{name:"Business analytics"}).isVisible());
 console.log("Fictional owner report reconciliation and related finance navigation passed.");
 await page.goto(base+"/subscriptions");await page.getByRole("heading",{name:"Permanent owner testing access"}).waitFor({timeout:15000});assert.equal(await page.getByRole("button",{name:"Subscribe via Paystack"}).count(),0);assert.equal(await page.getByText("Your free trial has ended.",{exact:false}).count(),0);
 console.log("Fictional founder entitlement displays permanent access without checkout or expiry.");
 await require("./workspace-save-mobile.cjs")(page,base,fixture);
 await require("./financial-mobile.cjs")(page,base,fixture);
 await require("./subscription-mobile.cjs")(page,base,fixture);
 await require("./first-steps.cjs")(page,base);
 await require("./offline-assistant-browser.cjs")(browser,page,base,fixture);
 await page.locator("#fh-sidebar").getByRole("button",{name:"Sign out",exact:true}).click();
 await page.waitForURL("**/login",{timeout:15000});assert.equal(await page.locator("#fh-sidebar").count(),0);
 await page.getByLabel("Email",{exact:true}).fill("staff@example.invalid");await page.getByLabel("Password",{exact:true}).fill("fictional-ci-password");
 await page.getByRole("button",{name:"Sign in",exact:true}).click();await page.waitForURL("**/dashboard",{timeout:15000});
 await page.getByText("No jobs yet.",{exact:true}).waitFor({timeout:15000});
 assert.equal(await page.getByText("Fictional Navigation Job",{exact:true}).count(),0);
 assert.equal(await page.locator("#fh-sidebar").getByRole("link",{name:"Invoices",exact:true}).count(),0);
 await page.locator("#fh-sidebar").getByRole("link",{name:"Search records",exact:true}).click();await page.getByLabel("Search records",{exact:true}).fill("QA-INVOICE");await page.getByText("No matching records.",{exact:true}).waitFor();assert.equal(await page.getByRole("link",{name:/QA-INVOICE-001/}).count(),0);
 await page.goto(base+"/reports");await page.getByRole("heading",{name:"Access restricted"}).waitFor({timeout:15000});
 assert.equal(await page.getByRole("heading",{name:"All-time payment reconciliation"}).count(),0);
 console.log("Fictional staff direct finance route is restricted.");
 console.log("Fictional sign-out/account change: previous owner job not visible and staff finance navigation hidden.");
 await require("./first-steps.cjs")(page,base,true);
 await require("./public-mobile.cjs")(browser,base);
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
