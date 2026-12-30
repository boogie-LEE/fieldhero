const assert = require("node:assert/strict");

// Exercise the real form against fictional PostgREST responses only.
module.exports = async function financialMobile(page, base, fixture) {
  assert.equal(base, "http://127.0.0.1:3000");
  assert.equal(fixture, "http://127.0.0.1:54321");
  for (const kind of ["invoice", "quote"]) {
    const endpoint = fixture + "/rest/v1/" + kind + "s*";
    const title = kind === "invoice" ? "Invoice" : "Quote";
    const headers = {"access-control-allow-origin":base};
    const writes = [], checks = [];
    const unavailable = {status:503, headers, json:{message:"Connection lost"}};
    await page.route(endpoint, async route => {
      const req = route.request(), params = new URL(req.url()).searchParams;
      if (req.method() === "POST") {
        writes.push(req.postDataJSON());
        if (writes.length===1) return route.fulfill(unavailable);
        return route.fulfill({status:409, headers, json:{code:"23505",message:"Already recorded"}});
      }
      if (req.method()==="GET" && params.has("id") && writes.length) {
        checks.push(Object.fromEntries(params));
        if(kind==="invoice" && writes.length===1) return route.fulfill(unavailable);
        const stored = {...writes[0], created_at:"2026-12-23T07:00:00Z"};
        return route.fulfill({headers,json:[stored]});
      }
      return route.fallback();
    });
    try {
      await page.setViewportSize({width:320,height:720});
      await page.goto(base+"/"+kind+"s");
      await page.getByText("QA-"+kind.toUpperCase()+"-001",{exact:true}).waitFor();
      const open = page.getByRole("button",{name:"New "+kind,exact:true}).first();
      const dialog = page.getByRole("dialog",{name:"New "+kind});
      await open.click();
      const ref = await dialog.getByLabel(title+" number").inputValue();
      const tax = dialog.getByLabel("Tax amount",{exact:true});
      const desc = dialog.getByLabel("Description for line 1");
      await desc.fill("Fictional repair");
      await dialog.getByLabel("Rate for line 1").fill("100");
      await tax.fill("15");
      await desc.fill("Fictional repair with parts");
      await dialog.getByLabel("Quantity for line 1").fill("2");
      assert.equal(await tax.inputValue(),"15");
      await dialog.getByRole("button",{name:/Use default tax/}).click();
      assert.equal(Number(await tax.inputValue()),0);
      await tax.fill("15");
      if(kind==="invoice") {
        await dialog.getByLabel("Amount paid",{exact:true}).fill("215");
        await dialog.getByText("Balance due",{exact:true}).waitFor();
      }
      assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Financial form overflow at 320px");
      const save=dialog.getByRole("button",{name:"Save "+kind,exact:true});
      await save.click();
      if(kind==="invoice"){
        await dialog.getByText(/Save unconfirmed/).first().waitFor();
        await dialog.getByRole("button",{name:"Keep draft",exact:true}).click();
        await open.click();
        assert.equal(await dialog.getByLabel(title+" number").inputValue(),ref);
        assert.equal(await tax.inputValue(),"15");
        await save.click();
      }
      await dialog.waitFor({state:"hidden"});
      await page.getByText(ref,{exact:true}).first().waitFor();
      assert.equal(await page.getByText(ref,{exact:true}).count(),1);
      assert.equal(writes.length, kind==="invoice" ? 2 : 1);
      assert.deepEqual(writes[0],writes.at(-1));
      assert.equal(writes[0].tax,15);
      assert.equal(writes[0].total,215);
      assert.match(writes[0].id,/^[0-9a-f-]{36}$/);
      if(kind==="invoice") assert(Number.isFinite(Date.parse(writes[0].paid_at)));
      for(const key of ["id","business_id","user_id"]) assert.equal(checks.at(-1)[key],"eq."+writes[0][key]);
      console.log(title+" kept manual tax and confirmed one record after an interrupted mobile save.");
    } finally {
      await page.unroute(endpoint);
    }
  }
};
