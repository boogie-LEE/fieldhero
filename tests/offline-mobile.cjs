// Local-only broken connection and conflict fixtures. No account or live writes.
const assert = require("node:assert/strict");
module.exports = async function offlineMobile(browser,base) {
  assert.equal(base,"http://127.0.0.1:3000");
  const context = await browser.newContext({viewport:{width:375,height:629},serviceWorkers:"block",isMobile:true,hasTouch:true});
  try {
    const page = await context.newPage(), errors = [], attempts = [], saved = new Set();
    page.setDefaultTimeout(12000);
    page.on("pageerror",e=>errors.push(e.name));
    let reads = 0;
    const jobs = Array.from({length:30},(_,i)=>({id:"job-"+i,title:"Demo "+i,status:"scheduled"}));
    const snapshot = {userId:"u",businessId:"b",role:"owner",business:{name:"Demo",currency_code:"ZAR"},
      expires:Date.now()+3600000,customers:[{id:"c",name:"Fictional"}],jobs,quotes:[],invoices:[],recordCounts:{jobs:40}};
    await page.route(base+"/api/offline*",r=>{
      if(r.request().method()==="GET"){reads++;return r.fulfill({json:snapshot})}
      const item = r.request().postDataJSON();
      attempts.push(item.id);
      if(saved.has(item.id))return r.fulfill({json:{id:item.id,alreadySaved:true}});
      const job = jobs.find(j=>j.id===item.target);
      if(!job||job.status!==item.base.status)return r.fulfill({status:409,json:{error:"Edit could not be confirmed."}});
      saved.add(item.id);
      job.status = item.patch.status;
      return r.abort("failed"); // commit accepted, phone loses the response
    });
    // A failed page navigation keeps its original address even when the
    // service worker serves the cached workspace over a dead Wi-Fi link.
    await page.route(base+"/jobs",r=>r.fulfill({path:require("node:path").join(__dirname,"../public/offline-workspace.html"),contentType:"text/html; charset=utf-8"}));
    await page.goto(base+"/jobs");
    await page.locator("#connection").filter({hasText:"No connection"}).waitFor();
    await page.goto(base+"/offline-workspace.html");
    await page.waitForFunction(()=>!document.querySelector("#setup").disabled);
    const setup = await page.locator("#setup").boundingBox();
    assert(setup && setup.y+setup.height<=629,"Setup must fit on the first phone screen");
    const secret = "local fictional passphrase";
    await page.route(base+"/api/offline",r=>r.abort("failed"),{times:1});
    await page.fill("#pass",secret);
    await page.click("#setup");
    await page.getByText(/Check your signal/).waitFor();
    assert.equal(await page.innerText("#connection"),"No connection");
    await page.fill("#pass",secret);
    await page.click("#setup");
    await page.locator("#workspace").waitFor();
    assert.equal(await page.innerText("#connection"),"Online");
    assert.equal(await page.locator("#Jobs article").count(),25);
    assert.match(await page.innerText("#coverage"),/30\/40 Jobs/);
    assert.equal(reads,1);
    await page.click("#sync");
    await page.getByText(/Workspace refreshed/).waitFor();
    assert.equal(reads,2,"No extra download on an empty queue");
    await context.setOffline(true);
    const edit = async index=>{
      await page.locator('[data-go="Jobs"]').click();
      await page.locator("#Jobs article").nth(index).locator("button").click();
      await page.selectOption("#jobStatus","completed");
      await page.click("#applyEdit");
      await page.getByText("Pending: 1",{exact:true}).waitFor();
    };
    await edit(0);
    await page.click("#lock");
    await page.fill("#pass",secret);
    await page.press("#pass","Enter");
    await page.getByText("Pending: 1",{exact:true}).waitFor();
    await context.setOffline(false);
    await page.locator("#status").filter({hasText:"Sync paused"}).waitFor();
    await page.click("#sync");
    await page.getByText(/All changes confirmed online/).waitFor();
    assert.deepEqual(attempts,[attempts[0],attempts[0]]);
    assert.equal(saved.size,1);
    assert.equal(jobs[0].status,"completed");
    await context.setOffline(true);
    await edit(1);
    jobs[1].status="cancelled";
    await context.setOffline(false);
    await page.locator("#pending").getByText(/Last online copy.*Cancelled/).waitFor();
    assert.match(await page.innerText("#pending"),/On this device.*Completed/);
    assert.equal(jobs[1].status,"cancelled");
    assert.equal(saved.size,1);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.deepEqual(errors,[]);
    console.log("Phone setup, encrypted job recovery, retry with one saved change and conflicting job status passed.");
  } finally { await context.close(); }
};
