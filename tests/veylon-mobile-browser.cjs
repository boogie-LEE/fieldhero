const {chromium,webkit}=require("playwright");
const assert=require("node:assert/strict");
const {pathToFileURL}=require("node:url");
const path=require("node:path");
const url=pathToFileURL(path.resolve("corporate-site/index.html")).href;
(async()=>{
 for(const [engine,type] of [["WebKit",webkit],["Chromium",chromium]]){
  const browser=await type.launch({headless:true});
  try{
   for(const [width,height] of [[320,568],[360,800],[375,667],[390,844],[393,852],[412,915],[430,932],[844,390],[768,1024],[1440,900]]){
    const phone=width<=900;const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1,reducedMotion:"reduce"});
    await page.goto(url);
    await page.emulateMedia({colorScheme:"dark"});assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),"dark");await page.emulateMedia({colorScheme:"light"});assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),"light");await page.keyboard.press("Tab");assert.equal(await page.evaluate(()=>document.activeElement?.textContent?.trim()),"Skip to content");await page.keyboard.press("Enter");assert.equal(await page.evaluate(()=>document.activeElement?.id),"top");
    assert(await page.locator("h1").isVisible(),engine+" "+width+" heading");
    const fit=()=>page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,inner:innerWidth}));
    let f=await fit();assert(f.scroll<=f.client+1,engine+" "+width+" horizontal overflow "+JSON.stringify(f));
    if(phone){
     const menu=page.locator(".mobile-nav summary");assert(await menu.isVisible());assert((await menu.boundingBox()).height>=44);
     assert(!(await page.locator(".desktop-nav").isVisible()));
     await menu.click();const link=page.locator(".mobile-nav nav a").filter({hasText:"Divisions"});assert(await link.isVisible());assert((await link.boundingBox()).height>=44);
     f=await fit();assert(f.scroll<=f.client+1,engine+" "+width+" open menu overflow");
     await link.click();assert.equal(new URL(page.url()).hash,"#divisions");
     await menu.click();assert(!(await link.isVisible()));
    }else{assert(await page.locator(".desktop-nav").isVisible());assert(!(await page.locator(".mobile-nav").isVisible()));}
    const cta=page.locator(".actions .cta");assert((await cta.boundingBox()).height>=44);
    const faq=page.locator(".faq summary").first();await faq.click();assert(await page.locator(".faq details").first().locator("p").isVisible());
    f=await fit();assert(f.scroll<=f.client+1,engine+" "+width+" FAQ overflow");
    const failedAssets=await page.locator("img").evaluateAll(imgs=>imgs.filter(i=>!i.complete||i.naturalWidth===0).length);assert.equal(failedAssets,0);
    for(const name of ["about.html","services.html","products.html","contact.html","privacy.html","af.html","zu.html"]){await page.goto(new URL(name,url).href);assert(await page.locator("h1").isVisible());const dims=await fit();assert(dims.scroll<=dims.client+1,engine+" "+width+" "+name+" overflow");}console.log(engine,width+"x"+height,"PASS");await page.close();
   }
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
