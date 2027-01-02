// Fictional user and localhost only. Do not contact Google, Paystack or hosted Supabase.
const assert=require("node:assert/strict");
module.exports=async function verifyOffline(browser,owner,base,fixture){
 assert.equal(base,"http://127.0.0.1:3000");
 assert.equal(fixture,"http://127.0.0.1:54321");
 await require("./offline-mobile.cjs")(browser,base);
 const storageState=await owner.context().storageState();
 const context=await browser.newContext({storageState,viewport:{width:375,height:740},serviceWorkers:"block"});
 const page=await context.newPage();
 page.setDefaultTimeout(12000);
 try{
   // This context starts at about:blank. Establish the fixture origin without mounting the authenticated shell twice.
   await page.goto(base+"/offline-assistant.html");
   await require("./assistant-responsive.cjs")(page,base,fixture);
   let pilot=false,remaining=30,requests=[];
   const headers={"access-control-allow-origin":base};
   await page.route(fixture+"/rest/v1/rpc/assistant_usage*",r=>r.request().method()==="OPTIONS"?r.continue():
     r.fulfill({headers,json:{used:30-remaining,limit:30,remaining,gemini_test:false,gemini_pilot:pilot}}));
   await page.route(fixture+"/functions/v1/fieldhero-assistant*",r=>{
     if(r.request().method()==="OPTIONS")return r.continue();
     requests.push(r.request().postDataJSON());
     return r.fulfill({status:503,headers,json:{error:"Fictional upstream unavailable"}});
   });
   await page.goto(base+"/assistant");
   await page.getByRole("button",{name:"Team announcement",exact:true}).click();
   await page.getByText("Subject: Team meeting",{exact:false}).first().waitFor();
   assert.equal(await page.locator(".fh-chat-composer textarea").count(),0);
   assert.equal(requests.length,0);
   pilot=true;
   await page.reload();
   const generate=page.getByRole("button",{name:"Generate fictional AI example"});
   await generate.waitFor();
   assert(await generate.isDisabled());
   await page.locator(".fh-chat-composer input[type=checkbox]").check();
   await generate.click();
   await page.getByText(/AI example unavailable/).waitFor();
   assert.equal(requests.length,1);
   assert.equal(requests[0].sampleOnly,true);
   assert.equal(requests[0].fictionalOnly,true);
   assert.equal(requests[0].prompt,"Fixed fictional example");
   assert.deepEqual(requests[0].history,[]);
   await page.getByText("Built-in template · not AI",{exact:true}).first().waitFor();
   assert.equal(await page.locator(".fh-chat-composer input[type=checkbox]").isChecked(),false);
   remaining=0;
   await page.reload();
   await page.getByText(/Daily AI quota reached/).first().waitFor();
   assert.equal(await generate.count(),0);
   await page.getByRole("button",{name:"Job plan",exact:true}).click();
   await page.getByText("Built-in template · not AI",{exact:true}).first().waitFor();
   assert.equal(requests.length,1);
   console.log("Local assistant, sample consent, fixed prompt, empty history, upstream failure and exhausted quota passed.");

   // Next.js normalises the loopback address to localhost. Keep the real
   // browser Origin and the production route's strict comparison intact.
   const origin="http://localhost:3000";
   const cookies=await context.cookies(base);
   assert(cookies.length>0);
   await context.addCookies(cookies.map(c=>({...c,domain:"localhost"})));
   const vault=origin+"/offline-workspace.html",name="Fixture new retained offline customer";
   const unlock=async()=>{await page.fill("#pass","local-only-fixture-password");await page.click("#unlock")};
   await page.goto(vault);
   assert.equal(await page.evaluate(async()=> (await fetch("/api/offline",{method:"POST",body:"{}"})).status),400);
   await page.fill("#pass","local-only-fixture-password");
   await page.click("#setup");
   await page.locator("#workspace").waitFor();
   await context.setOffline(true);
   await page.fill("#name",name);
   await page.click("#draft button[type=submit]");
   await page.getByText("Pending: 1",{exact:true}).waitFor();
   await page.selectOption("#kind","job");
   await page.locator("#customer").selectOption({label:name+" (pending)"});
   await page.fill("#name","Fixture new dependent job");
   await page.click("#draft button[type=submit]");
   await page.getByText("Pending: 2",{exact:true}).waitFor();
   await page.locator("#pending article button").first().click();
   await page.getByText(/A pending draft uses/).waitFor();
   page.once("dialog",d=>d.accept());
   await page.locator("#pending article button").last().click();
   await page.getByText("Pending: 1",{exact:true}).waitFor();
   await page.click("#lock");
   assert.equal(await page.locator("#records").innerText({timeout:1500}),"");
   assert(!await page.evaluate(n=>localStorage.getItem("fh-offline-workspace-v1").includes(n),name));
   await unlock();
   await page.getByText("Pending: 1",{exact:true}).waitFor();
   let attempts=[],receipts=[],deny=false;
   await page.route(origin+"/api/offline*",async r=>{
     if(deny)return r.fulfill({status:403,json:{error:"Access ended"}});
     if(r.request().method()!=="POST")return r.continue();
     const originalHeaders=await r.request().allHeaders();
     assert.equal(originalHeaders.origin,origin);
     const result=await r.fetch({headers:originalHeaders});
     const receipt=await result.json();
     attempts.push(r.request().postDataJSON().id);
     receipts.push(receipt);
     if(!result.ok())console.log("Fictional offline API rejected sync",result.status(),receipt.error);
     // First server insert succeeds, but the response is lost on the device.
     if(attempts.length===1)return r.abort("failed");
     return r.fulfill({response:result});
   });
   await context.setOffline(false);
   await page.getByText(/Sync paused/).waitFor();
   assert.equal(receipts[0]?.id,attempts[0]);
   assert.equal(attempts.length,1);
   await page.getByText("Pending: 1",{exact:true}).waitFor();
   await page.reload();
   await unlock();
   await page.getByText(/All changes confirmed online/).waitFor();
   await page.getByText("Pending: 0",{exact:true}).waitFor();
   assert.deepEqual(attempts,[attempts[0],attempts[0]]);
   assert.equal(receipts[1].alreadySaved,true);
   assert.equal(await page.locator("#records article").filter({hasText:name}).count(),1);
   deny=true;
   await page.click("#sync");
   await page.getByText(/Access could not be confirmed/).waitFor();
   assert(!await page.locator("#workspace").isVisible());
   await context.setOffline(true);
   await unlock();
   await page.getByText("Offline workspace expired",{exact:true}).waitFor();
   assert.equal(await page.locator("#records article").count(),0);
   console.log("Encrypted offline drafts, dependency guard, lock, lost receipt, deduplicated replay and permission expiry passed.");
 }finally{await context.close()}
 const pwa=await browser.newContext({serviceWorkers:"allow",viewport:{width:360,height:720}});
 try{
   const tools=await pwa.newPage();
   tools.setDefaultTimeout(12000);
   await tools.goto(base+"/offline-assistant.html");
   await tools.evaluate(async()=>{await navigator.serviceWorker.register("/sw.js");await navigator.serviceWorker.ready;});
   await tools.waitForFunction(()=>!!navigator.serviceWorker.controller);
   await pwa.setOffline(true);
   await tools.reload();
   await tools.fill("#revenue","45000");await tools.fill("#expenses","18000");await tools.fill("#jobs","25");
   await tools.click("#fcalc");
   const result=await tools.innerText("#fresult");
   assert.match(result,/27000.00/);assert.match(result,/60.00%/);assert.match(result,/1800.00/);
   await tools.goto(base+"/offline-workspace.html");
   await tools.locator("#setup").waitFor();
   assert.equal(await tools.locator("#connection").getAttribute("data-online"),"false");
   console.log("Service worker offline reload, calculators and offline workspace shell passed.");
 }finally{await pwa.close()}
};
