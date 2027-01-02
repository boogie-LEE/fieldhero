// Only use the fictional loopback fixture. No real provider calls or record writes.
const assert=require("node:assert/strict");
module.exports=async function assistantResponsive(page,base,fixture){
 assert.equal(base,"http://127.0.0.1:3000");assert.equal(fixture,"http://127.0.0.1:54321");
 const previous=page.viewportSize();const calls=[];const headers={"access-control-allow-origin":base};let providerCalls=0,admin=false,providerBody=null;
 const usage=fixture+"/rest/v1/rpc/assistant_usage*", provider=fixture+"/functions/v1/fieldhero-assistant*", history=fixture+"/rest/v1/assistant_conversations*";
 const watch=req=>{const u=new URL(req.url());if(u.origin!==fixture||req.method()!=="GET")return;const cols=u.searchParams.get("select")||"";if(u.pathname.endsWith("/customers")&&cols==="id,name")calls.push("customers");if(u.pathname.endsWith("/jobs")&&cols.includes("scheduled_date,scheduled_time,assigned_employee_id,estimated_hours"))calls.push("jobs");if(u.pathname.endsWith("/employees")&&cols.includes("working_start,working_end"))calls.push("employees");if(u.pathname.endsWith("/assistant_conversations"))calls.push("history")};
 const layout=async()=>{const view=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,stream:getComputedStyle(document.querySelector(".fh-chat-stream")).overflowY,composer:document.querySelector(".fh-chat-composer")?.getBoundingClientRect().height??0}));assert(view.scroll<=view.width+1,JSON.stringify(view));assert.equal(view.stream,"visible",JSON.stringify(view));return view};
 await page.route(usage,r=>r.request().method()==="OPTIONS"?r.fallback():r.fulfill({headers,json:{used:0,limit:30,remaining:30,gemini_test:admin,gemini_pilot:false}}));
 await page.route(provider,r=>{if(r.request().method()==="OPTIONS")return r.fallback();providerCalls++;providerBody=r.request().postDataJSON();return admin?r.fulfill({headers,json:{answer:"Fictional assistant response."}}):r.fulfill({status:503,headers,json:{error:"Unexpected provider request from local draft"}})});
 await page.route(history,r=>r.request().method()==="GET"?r.fulfill({headers,json:[]}):r.fallback());
 page.on("request",watch);
 try {
  // Set the fixture theme on the already loaded same-origin page. Reloading a freshly mounted page interrupted the WebKit auth handshake.
  assert.equal(new URL(page.url()).origin,base);
  await page.waitForLoadState("networkidle");
  const priorTheme=await page.evaluate(()=>localStorage.getItem("fh-theme"));
  await page.evaluate(()=>localStorage.setItem("fh-theme","dark"));await page.goto(base+"/assistant");
  const quotation=page.getByRole("button",{name:"Quotation",exact:true});
  await quotation.waitFor();await page.waitForFunction(()=>document.documentElement.classList.contains("fh-dark"));
  for(const width of [320,375,390,430]){await page.setViewportSize({width,height:740});await layout();assert.equal(await page.locator('[data-testid="assistant-template-choices"]').count(),1);assert.equal(await quotation.count(),1);assert.equal(await page.locator(".fh-chat-composer").count(),0);}
  assert.equal(await page.evaluate(()=>scrollY),0,"Initial assistant must not scroll the page on mounting.");
  assert.deepEqual(calls,[],"Private records and saved conversations should not be fetched before being opened.");
  await page.setViewportSize({width:375,height:740});
  await page.getByRole("button",{name:"Team announcement",exact:true}).click();
  await page.getByText("Subject: Team meeting",{exact:false}).first().waitFor();
  assert.equal(providerCalls,0);await layout();
  assert.equal(await page.locator('[data-testid="assistant-template-choices"]').count(),0);
  await page.getByRole("button",{name:"Edit",exact:true}).click();
  await page.getByRole("textbox",{name:"Edit",exact:true}).fill("Fixture announcement draft with a long private message.");
  await page.getByRole("button",{name:"Apply edit",exact:true}).click();
  await page.getByText("Fixture announcement draft with a long private message.",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Add template",exact:true}).click();
  assert.equal(await page.locator('[data-testid="assistant-template-choices"]').count(),1);
  await page.getByRole("button",{name:"Job plan",exact:true}).click();
  assert.equal(await page.locator('[data-testid="assistant-template-choices"]').count(),0);
  await page.getByRole("button",{name:"Saved conversations",exact:true}).click();
  await page.getByText("Save a conversation to revisit it on another device.",{exact:true}).waitFor();
  assert.equal(calls.filter(c=>c==="history").length,1);
  await page.getByRole("button",{name:"Saved conversations",exact:true}).click();
  await page.getByRole("button",{name:"Business tools",exact:true}).click();
  await page.getByRole("heading",{name:"Review quotation",exact:true}).waitFor();
  await page.waitForFunction(()=>{const s=Array.from(document.querySelectorAll(".fh-assistant-business select")).find(el=>el.options[0]?.textContent==="Select real customer before saving");return s&&!s.disabled});
  assert(!await page.locator(".fh-assistant-chat").count(),"Chat must be removed when private tools are visible.");
  assert.equal(calls.filter(c=>c==="customers").length,1);
  assert.equal(calls.filter(c=>c==="jobs"||c==="employees").length,0);
  const description=page.getByLabel("Description",{exact:true});await description.fill("Fixture unsaved line");
  await page.getByRole("button",{name:"Financial analysis",exact:true}).click();
  await page.getByRole("heading",{name:"Manual financial calculator",exact:true}).waitFor();
  assert.equal(await page.getByLabel("Revenue",{exact:true}).inputValue(),"");
  await page.getByLabel("Revenue",{exact:true}).fill("45000");await page.getByLabel("Expenses",{exact:true}).fill("18000");await page.getByLabel("Completed jobs",{exact:true}).fill("25");
  await page.getByText("ZAR 27000.00",{exact:true}).waitFor();
  assert.equal(calls.filter(c=>c==="jobs"||c==="employees").length,0);
  await page.getByRole("button",{name:"Smart scheduler",exact:true}).click();
  await page.getByRole("heading",{name:"Schedule an existing job",exact:true}).waitFor();
  await page.waitForFunction(()=>{const s=Array.from(document.querySelectorAll(".fh-assistant-business select")).find(el=>el.options[0]?.textContent==="Select open job");return s&&!s.disabled});
  assert.equal(calls.filter(c=>c==="jobs").length,1);assert.equal(calls.filter(c=>c==="employees").length,1);
  await page.getByRole("button",{name:"Quotation builder",exact:true}).click();
  assert.equal(await description.inputValue(),"Fixture unsaved line");
  assert.equal(calls.filter(c=>c==="customers").length,1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.getByRole("button",{name:"Chat",exact:true}).click();
  await page.getByText("Fixture announcement draft with a long private message.",{exact:true}).waitFor();
  await layout();assert.equal(providerCalls,0);
  // Administrator fictional test mode: consent is still required; suggested prompt changes only when unedited.
  await page.waitForLoadState("networkidle");admin=true;await page.reload();const prompt=page.getByRole("textbox",{name:"Fictional prompt"});await prompt.waitFor();
  await page.getByRole("button",{name:"Quotation",exact:true}).click();assert.match(await prompt.inputValue(),/fictional quotation/i);
  await page.getByRole("button",{name:"Job plan",exact:true}).click();assert.match(await prompt.inputValue(),/fictional five-day schedule/i);
  await prompt.fill("Fictional example for a training business.");
  await page.getByRole("button",{name:"Quotation",exact:true}).click();assert.equal(await prompt.inputValue(),"Fictional example for a training business.");
  const send=page.getByRole("button",{name:"Send",exact:true});assert(await send.isDisabled());assert.equal(providerCalls,0);
  await page.locator(".fh-chat-composer input[type=checkbox]").check();await send.click();
  await page.getByText("Fictional assistant response.",{exact:true}).waitFor();assert.equal(providerCalls,1);assert.equal(providerBody.fictionalOnly,true);assert.deepEqual(providerBody.history,[]);assert.equal(providerBody.prompt,"Fictional example for a training business.");
  assert.equal(await page.locator(".fh-chat-composer input[type=checkbox]").isChecked(),false);
  // Wait for the final usage refresh and mutation lifecycle before restoring fixture routes.
  await page.waitForFunction(()=>{const b=document.querySelector('.fh-assistant-toolbar button[aria-label="Save conversation"]');return b&&!b.disabled});
  await page.evaluate(theme=>{if(theme)localStorage.setItem("fh-theme",theme);else localStorage.removeItem("fh-theme")},priorTheme);
  admin=false;await page.reload();await page.getByRole("button",{name:"Quotation",exact:true}).waitFor();await page.waitForLoadState("networkidle");
  console.log("Assistant responsive: 320/375/390/430px dark mode, one template picker, no initial jump or nested scroll, private tabs lazy, unsaved drafts retained; local mode makes no upstream calls and fictional test mode requires consent.");
 } finally {page.off("request",watch);await page.unroute(usage);await page.unroute(provider);await page.unroute(history);if(previous)await page.setViewportSize(previous)}
};
