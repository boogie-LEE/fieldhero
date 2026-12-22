// Local build and fictional data only. These are browser profiles, not hardware.
const assert=require("node:assert/strict");
const {devices}=require("playwright");
module.exports=async function verifyPublicMobile(browser,base,profiles=["iPhone 13 Mini","Pixel 7"]){
  assert.equal(base,"http://127.0.0.1:3000");
  for(const device of profiles){
    const ctx=await browser.newContext({...devices[device],serviceWorkers:"block",reducedMotion:"reduce"});
    try{
      const page=await ctx.newPage();
      page.setDefaultTimeout(10000);
      const widthCheck=async label=>{
        const {full,screen}=await page.evaluate(()=>({full:document.documentElement.scrollWidth,screen:document.documentElement.clientWidth}));
        assert(full<=screen+1,device+" "+label+" overflow "+full+"/"+screen);
      };
      await page.goto(base+"/demo");
      const input=page.getByRole("textbox",{name:"Sample job title"});
      await input.waitFor();
      const title="DeviceFixture"+"a".repeat(73);
      await input.tap();
      await input.fill(title);
      await page.getByRole("button",{name:"Add sample job"}).tap();
      await page.getByText(title,{exact:true}).waitFor();
      await widthCheck("job title");
      await page.getByRole("button",{name:/^customers$/i}).tap();
      await page.getByText("Sample Workshop",{exact:true}).waitFor();
      await page.getByRole("button",{name:/^invoices$/i}).tap();
      await page.getByText(/DEMO-002/).waitFor();
      const {width,height}=devices[device].viewport;
      await page.setViewportSize({width:height,height:width});
      await widthCheck("invoices landscape");
      await page.getByRole("button",{name:/^jobs$/i}).tap();
      await page.getByText(title,{exact:true}).waitFor();
      assert.equal(await page.getByText(title,{exact:true}).count(),1);
      await page.setViewportSize({width,height});
      await widthCheck("jobs portrait");
      await page.getByRole("button",{name:"Reset demo"}).tap();
      await page.getByText(title,{exact:true}).waitFor({state:"detached"});
      for(const route of ["terms","privacy","paia"]){
        const response=await page.goto(base+"/"+route);
        assert.equal(response.status(),200);
        await page.getByText(/2026\/377501\/07/).first().waitFor();
        const links=page.getByRole("navigation",{name:"On this page"}).locator("a");
        assert(await links.count()>=8);
        await links.last().tap();
        await page.waitForURL(/#part-\d+$/);
        assert.equal(await page.locator("main section:target").count(),1);
        await widthCheck(route);
        assert.equal(await page.locator('a[href="/account-deletion"]').count(),1);
      }
      console.log("Fictional touch profile passed:",device,"orientation, long job, tabs, reset and legal navigation.");
    }finally{await ctx.close()}
  }
};
