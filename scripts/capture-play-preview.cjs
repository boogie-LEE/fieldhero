const {chromium}=require("playwright");const fs=require("node:fs");const assert=require("node:assert/strict");
const base=process.env.FH_SMOKE_URL||"http://127.0.0.1:3000";
const play=process.env.FH_CAPTURE_PLAY==="1";
const out=play?"play-origin-preview":"play-listing-preview";
const dims=p=>{const b=fs.readFileSync(p);return [b.readUInt32BE(16),b.readUInt32BE(20)]};
(async()=>{fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:432,height:960},deviceScaleFactor:2,serviceWorkers:"block",reducedMotion:"reduce"});
 async function capture(name){await page.locator("h1").first().waitFor({state:"visible"});await page.evaluate(()=>document.fonts.ready);const file=out+"/"+name+".png";await page.screenshot({path:file,animations:"disabled"});assert.deepEqual(dims(file),[864,1920]);}
 async function go(route){const r=await page.goto(base+route,{waitUntil:"domcontentloaded"});assert(r&&r.ok(),route);assert.equal(new URL(page.url()).pathname,route);}
 if(play){await go("/play-access");await capture("01-account-access");await go("/login");await capture("02-sign-in");await go("/account-deletion");await capture("03-account-deletion");}
 else{
  await go("/demo");await capture("01-demo-jobs");await page.getByRole("button",{name:"customers",exact:true}).click();await capture("02-demo-customers");await page.getByRole("button",{name:"invoices",exact:true}).click();await capture("03-demo-invoices");await go("/login");await capture("04-account-sign-in");await go("/account-deletion");await capture("05-account-deletion");
  const logo=fs.readFileSync("public/fieldhero-icon.svg","utf8");
  const mark=logo.replace(' rx="128"','');
  const graphic=await browser.newPage({viewport:{width:512,height:512},deviceScaleFactor:1});
  const iconPath=out+"/fieldhero-icon-512.png";await graphic.setContent('<html><body style="margin:0;background:#2563eb"><div style="width:512px;height:512px">'+mark+'</div></body></html>');await graphic.screenshot({path:iconPath});assert.deepEqual(dims(iconPath),[512,512]);assert(fs.statSync(iconPath).size<=1024*1024);
  await graphic.setViewportSize({width:1024,height:500});
  await graphic.setContent('<html><body style="margin:0;background:#0f2e72;color:#fff;font-family:Arial,sans-serif"><div style="height:500px;box-sizing:border-box;display:flex;align-items:center;gap:48px;padding:76px;background:linear-gradient(115deg,#0f2e72,#2563eb)"><div style="width:220px;height:220px;flex:none;filter:drop-shadow(0 10px 20px #0b1e4a66)">'+logo+'</div><div style="flex:1"><div style="font-size:66px;font-weight:700;letter-spacing:-2px">FieldHero</div><div style="font-size:33px;line-height:1.3;margin-top:18px;color:#e0ecff">Manage field service operations</div><div style="font-size:21px;margin-top:24px;color:#c5dbff">Jobs · Customers · Quotes · Invoices</div></div></div></body></html>');
  const feature=out+"/fieldhero-feature-1024x500.png";await graphic.screenshot({path:feature});assert.deepEqual(dims(feature),[1024,500]);await graphic.close();
 }
 fs.writeFileSync(out+"/README.txt",play?"Actual Play-mode browser public-page captures (864 x 1920). Not signed Android app screenshots. Capture actual app workspace screens with fictional data before submission.\n":"Actual website browser captures (864 x 1920) with fictional demo data; demo is not accessible in Play mode. Do not submit these as signed Android app screenshots. Store icon and feature graphic rendered from FieldHero brand assets; review before uploading.\n");
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
