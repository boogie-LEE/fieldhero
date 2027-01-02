// WebKit with an emulated phone viewport, using the same local fixture as Chromium.
// No physical handset or Paystack interaction is implied by this suite.
const {webkit,devices}=require("playwright");
const assert=require("node:assert/strict");
const base="http://127.0.0.1:3000", fixture="http://127.0.0.1:54321";
(async()=>{
  const browser=await webkit.launch({headless:true});
  try{
    await require("./beta-login.cjs")(browser,base);
    await require("./public-mobile.cjs")(browser,base,["iPhone 13 Mini"]);
    const ctx=await browser.newContext({...devices["iPhone 13 Mini"],serviceWorkers:"block",reducedMotion:"reduce"});
    const page=await ctx.newPage();
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.name);console.error("Page error (local fixture)",String(e.message).replace(/\?[^\s)]+/g,"?[redacted]"),String(e.stack||"").split("\n").slice(0,4).join("\n"));});
    page.on("requestfailed",r=>{const u=new URL(r.url());if([base,fixture].includes(u.origin))console.log("Fixture request failed",r.method(),u.origin+u.pathname,r.failure()?.errorText);});
    const external=[];
    await ctx.route(/^https?:/,route=>{
      const origin=new URL(route.request().url()).origin;
      if(origin===base||origin===fixture)return route.continue();
      external.push(origin);
      return route.abort();
    });
    page.setDefaultTimeout(20000);
    await page.goto(base+"/login");
    await page.getByLabel("Email",{exact:true}).fill("owner@example.invalid");
    await page.getByLabel("Password",{exact:true}).fill("fictional-ci-password");
    await page.getByRole("button",{name:"Sign in",exact:true}).tap();
    await page.waitForURL("**/dashboard");
    await page.getByText("Fictional Navigation Job",{exact:true}).first().waitFor();
    await require("./report-mobile.cjs")(page,base,fixture);
    await require("./workspace-save-mobile.cjs")(page,base,fixture);
    await require("./financial-mobile.cjs")(page,base,fixture);
    await require("./assistant-responsive.cjs")(page,base,fixture);
    await require("./subscription-mobile.cjs")(page,base,fixture);
    assert.deepEqual(errors,[],"Unhandled page errors");
    assert.deepEqual(external,[],"Unexpected remote requests in local billing flow");
    console.log("WebKit iPhone profile passed sign-in, expired access, three billing callbacks and layout checks.");
    await ctx.close();
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
