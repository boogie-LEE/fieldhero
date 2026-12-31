// Never log in to a hosted project. Only send fictional input to the local fixture.
const { chromium, webkit, devices } = require("playwright");
const assert = require("node:assert/strict");
const base = "http://127.0.0.1:3000", fixture = "http://127.0.0.1:54321";

async function check(engine, device) {
  const browser = await engine.launch({headless:true});
  try {
    const ctx = await browser.newContext({...devices[device], serviceWorkers:"block", reducedMotion:"reduce"});
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    const errors = [], unexpected = [];
    page.on("pageerror", e=>errors.push(e.name));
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
    await page.goto(base+"/subscriptions");
    await page.getByText("Pilot trial",{exact:true}).waitFor();
    await page.getByText(/Checkout and automatic renewal are disabled/).waitFor();
    await require("./report-mobile.cjs")(page,base,fixture);
    await require("./workspace-save-mobile.cjs")(page,base,fixture);
    await require("./financial-mobile.cjs")(page,base,fixture);
    ended = true;
    await page.evaluate(()=>window.dispatchEvent(new Event("fh-billing-changed")));
    await page.getByRole("heading",{name:"Beta workspace unavailable"}).waitFor();
    assert.equal(await page.locator("[data-fh-page-content]").count(),0);
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
    console.log(device+" passed beta sign-in, reporting, save recovery, billing and end of access");
  } finally { await browser.close(); }
}

(async()=>{
  await check(webkit,"iPhone 13 Mini");
  await check(chromium,"Pixel 7");
})().catch(e=>{console.error(e);process.exitCode=1});
