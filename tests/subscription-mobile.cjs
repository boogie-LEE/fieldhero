// Run inside authenticated-navigation.cjs using its local fictional owner only.
const assert = require("node:assert/strict");
module.exports = async function subscriptionMobile(page,base,fixture) {
  assert.equal(base, "http://127.0.0.1:3000");
  assert.equal(fixture, "http://127.0.0.1:54321");
  const trialEnd = "2025-01-01T12:00:00Z";
  const scope = page.locator(".fh-access-summary");
  let plan = null, requested = null, staff = 0, configs = 0, summaries = 0;
  const verificationCalls=[];
  const route = (path,fn) => page.route(fixture+path+"*", async r=>{
    if(r.request().method()==="OPTIONS") return r.continue();
    return r.fulfill({json:fn(r.request()),headers:{"access-control-allow-origin":base}});
  });
  const paths = ["/rest/v1/rpc/workspace_billing_status","/rest/v1/rpc/subscription_owner_overview",
    "/rest/v1/rpc/billing_staff_profiles","/functions/v1/subscription-billing"];
  await route(paths[0],()=>({
    status:plan?"active":"trial",internal_testing:false,plan,paid_plan:plan,
    period_end:"2099-12-31T12:00:00Z",trial_ends_at:trialEnd,active:!!plan,
    employee_limit:plan==="starter"?5:plan==="pro"?15:plan?null:0,staff_count:2,
    pro:["pro","enterprise"].includes(plan),enterprise:plan==="enterprise"
  }));
  await route(paths[1],()=>{summaries++;return {status:plan?"active":"trial",trial_ends_at:trialEnd,
    period_end:"2099-12-31T12:00:00Z",failure_at:null,change:null,linked:!!plan}});
  await route(paths[2],()=>{staff++;return []});
  await route(paths[3],req=>{
    const data = req.postDataJSON();
    if(data.action==="verify"&&requested&&data.reference==="fixture-"+requested){
      verificationCalls.push(data.reference);
      if(verificationCalls.length===1)return {verified:false};
      if(verificationCalls.length===2)return {};
      plan=requested;
      return {verified:true};
    }
    assert.equal(data.action,"config");
    configs++;
    return {ready:{starter:true,pro:true,enterprise:true},pending:null,pendingElsewhere:false,linked:!!plan};
  });
  try {
    await page.setViewportSize({width:320,height:720});
    await page.goto(base+"/subscriptions");
    await scope.getByText("Trial ended",{exact:true}).first().waitFor({timeout:15000});
    const subscribe=page.getByRole("button",{name:"Subscribe via Paystack",exact:true});
    await subscribe.first().waitFor({timeout:15000});
    assert.equal(await subscribe.count(),3);
    assert(await subscribe.first().isDisabled());
    assert.match(await scope.innerText(),/2025/);
    assert.doesNotMatch(await scope.innerText(),/2099|Enterprise|Unlimited|Paid access ends/);
    assert.equal(await page.locator("#fh-sidebar").getByText("Offline workspace · Locked",{exact:true}).count(),1);
    assert.deepEqual({configs,summaries,staff},{configs:1,summaries:1,staff:0});
    for(const width of [320,360,375,390,430,640]){
      await page.setViewportSize({width,height:720});
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
      const layout=await page.evaluate(()=>({
        overflow:document.documentElement.scrollWidth>window.innerWidth+1,
        small:[...document.querySelectorAll(".fh-subscriptions button,.fh-bottom a,.fh-bottom button")]
          .filter(el=>el.offsetWidth>0&&(el.offsetHeight<44||el.offsetWidth<44)).map(el=>el.innerText),
        clipped:[...document.querySelectorAll(".fh-subscriptions button,.fh-access-summary > div")]
          .some(el=>el.scrollWidth>el.clientWidth+1)
      }));
      assert.deepEqual(layout,{overflow:false,small:[],clipped:false},"Billing layout "+width+" "+JSON.stringify(layout));
    }
    console.log("Billing labels, tap targets and overflow passed at 320, 360, 375, 390, 430 and 640px. One overview, one configuration, zero staff calls.");
    await page.setViewportSize({width:375,height:720});
    for(const tier of ["starter","pro","enterprise"]){
      requested=tier;plan=null;
      const before={configs,summaries};
      await page.goto(base+"/subscriptions?reference=fixture-"+tier);
      if(tier==="starter"){
        for(let i=1;i<=2;i++){
          const retry=page.getByRole("button",{name:"Check payment again",exact:true});
          await retry.waitFor({timeout:15000});
          assert.equal(await subscribe.count(),0);
          assert.equal(plan,null);
          assert.equal(page.url(),base+"/subscriptions?reference=fixture-starter");
          assert.match(await scope.innerText(),/Trial ended/);
          assert.equal(verificationCalls.length,i);
          assert.deepEqual({configs,summaries},before);
          const resp=page.waitForResponse(res=>res.url()===fixture+paths[3]&&res.request().method()==="POST");
          await retry.click();
          await resp;
        }
      }
      await page.waitForURL(base+"/subscriptions",{timeout:15000});
      await scope.getByText(tier[0].toUpperCase()+tier.slice(1),{exact:true}).waitFor({timeout:15000});
      await page.getByRole("button",{name:"Current plan",exact:true}).waitFor();
      assert.equal(plan,tier);
      await page.getByText("Manage existing subscription",{exact:true}).first().waitFor();
      assert.deepEqual({configs,summaries},{configs:before.configs+1,summaries:before.summaries+1});
      assert.equal(await page.getByRole("button",{name:"Current plan",exact:true}).count(),1);
      assert.equal(await page.locator("#fh-sidebar").locator("a[href='/offline-workspace.html']").count(),tier==="enterprise"?1:0);
    }
    assert.deepEqual(verificationCalls,["fixture-starter","fixture-starter","fixture-starter","fixture-pro","fixture-enterprise"]);
    console.log("Unconfirmed and empty payment replies kept access locked. Retry reused the same reference with no new checkout.");
    console.log("All three fictional payment callbacks refreshed their matching plan and offline link.");
  } finally {
    for(const path of paths) await page.unroute(fixture+path+"*");
    await page.setViewportSize({width:1440,height:900});
  }
};
