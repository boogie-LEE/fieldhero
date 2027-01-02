// Never log in to a hosted project. Only send fictional input to the local fixture.
const { chromium, webkit, devices } = require("playwright");
const assert = require("node:assert/strict");
const base = "http://127.0.0.1:3000", fixture = "http://127.0.0.1:54321";

async function check(engine, device) {
  const browser = await engine.launch({headless:true});
  try {
    await require("./offline-mobile.cjs")(browser,base);
    const ctx = await browser.newContext({...devices[device], serviceWorkers:"block", reducedMotion:"reduce"});
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    const errors = [], unexpected = [], localAliases = new Set();
    page.on("pageerror",e=>{errors.push(e.name);console.error("Page error (local fixture)",String(e.message).replace(/\?[^\s)]+/g,"?[redacted]"),String(e.stack||"").split("\n").slice(0,4).join("\n"));});
    page.on("requestfailed",r=>{const u=new URL(r.url());if([base,fixture].includes(u.origin))console.log("Fixture request failed",r.method(),u.origin+u.pathname,r.failure()?.errorText);});
    const expires = new Date(Date.now()+86400000).toISOString();
    let ended = false;
    await ctx.route(/^https?:/, route=>{
      const url = new URL(route.request().url());
      if (url.origin === fixture && url.pathname.endsWith("/rpc/workspace_billing_status") &&
          route.request().method() === "POST") {
        const status = {status:"trialing",plan:"enterprise",active:true,pro:true,enterprise:true,
          period_end:expires,trial_ends_at:expires,internal_testing:false,staff_count:0};
        return route.fulfill({headers:{"access-control-allow-origin":base},
          contentType:"application/json",body:JSON.stringify(ended?null:status)});
      }
      if ([base,fixture].includes(url.origin)) return route.continue();
      // Next may spell the local app host as localhost in asset or prefetch URLs.
      // Resolve only local GETs to our running test server, never an external host.
      if (url.origin === "http://localhost:3000" && route.request().method()==="GET") {
        localAliases.add(route.request().resourceType()+" "+url.pathname);
        url.hostname="127.0.0.1";
        return route.continue({url:url.href});
      }
      unexpected.push(url.origin);
      return route.abort();
    });
    await page.goto(base+"/dashboard");
    await page.waitForURL("**/login");
    await page.goto(base+"/login#tester=T20");
    const email = page.getByLabel("Email",{exact:true});
    await page.waitForFunction(()=>!location.hash && document.getElementById("email")?.value);
    assert.equal(await email.inputValue(),"pilot20@fieldhero.example");
    await page.getByLabel("Password",{exact:true}).fill("fictional-ci-password");
    await page.getByRole("button",{name:"Sign in",exact:true}).tap();
    await page.waitForURL("**/dashboard");
    await page.getByText("Fictional Navigation Job",{exact:true}).first().waitFor();
    const task = page.getByRole("link",{name:"Open offline workspace",exact:true});
    await task.waitFor();
    assert.equal(await task.getAttribute("href"),"/offline-workspace.html");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    // A hard navigation makes one shell membership lookup and one settings read
    // for both the form and the logo. The server may decline an update with no row.
    const reads = [], edits = [];
    const observe = req=>{
      const u = new URL(req.url());
      if (u.origin===fixture && req.method()==="GET" &&
          ["/rest/v1/businesses","/rest/v1/business_members"].includes(u.pathname))
        reads.push([u.pathname,u.searchParams.get("select")]);
    };
    const endpoint = fixture+"/rest/v1/businesses*";
    await page.route(endpoint, route=>{
      if(route.request().method()!=="PATCH") return route.fallback();
      edits.push(new URL(route.request().url()).searchParams.get("id"));
      return route.fulfill({headers:{"access-control-allow-origin":base},json:[]});
    });
    page.on("request",observe);
    try {
      await page.getByRole("button",{name:"Account menu",exact:true}).tap();
      await page.locator("#fh-profile-menu").getByRole("link",{name:"Business settings"}).tap();
      await page.waitForURL(base+"/settings");
      const name = page.getByLabel("Business name",{exact:true});
      await name.waitFor();
      assert.equal(reads.length,1,JSON.stringify(reads));
      assert(reads[0][1]?.includes("logo_url") && reads[0][1].includes("address"));
      reads.length=0;
      await page.reload();
      await name.waitFor();
      assert.equal(reads.filter(([p])=>p.endsWith("/business_members")).length,1,JSON.stringify(reads));
      const settings=reads.filter(([p])=>p.endsWith("/businesses"));
      assert.equal(settings.length,2,JSON.stringify(settings));
      assert(settings.some(([,cols])=>cols?.includes("logo_url")&&cols.includes("address")));
      await name.fill("Fictional edit");
      await name.evaluate(el=>{el.form.requestSubmit();el.form.requestSubmit()});
      await page.getByText(/Changes could not be confirmed/).waitFor();
      assert.deepEqual(edits,["eq.20000000-0000-4000-8000-000000000001"]);
      assert.equal(await name.inputValue(),"Fictional edit");
      console.log("Confirmed scoped settings reads, duplicate-submit lock and failed-save feedback.");
    } finally {
      page.off("request",observe);
      await page.unroute(endpoint);
    }
    await page.goto(base+"/subscriptions");
    await page.getByText("Pilot trial",{exact:true}).waitFor();
    await page.getByText(/Checkout and automatic renewal are disabled/).waitFor();
    await require("./report-mobile.cjs")(page,base,fixture);
    await require("./workspace-save-mobile.cjs")(page,base,fixture);
    await require("./financial-mobile.cjs")(page,base,fixture);
    await require("./assistant-responsive.cjs")(page,base,fixture);
    ended = true;
    await page.evaluate(()=>window.dispatchEvent(new Event("fh-billing-changed")));
    await page.getByRole("heading",{name:"Beta workspace unavailable"}).waitFor();
    assert.equal(await page.locator("[data-fh-page-content]").count(),0);
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
    if(localAliases.size) console.log("Local GET aliases", [...localAliases]);
    console.log(device+" passed beta sign-in, reporting, save recovery, billing and end of access");
  } finally { await browser.close(); }
}

(async()=>{
  await check(webkit,"iPhone 13 Mini");
  await check(chromium,"Pixel 7");
})().catch(e=>{console.error(e);process.exitCode=1});
