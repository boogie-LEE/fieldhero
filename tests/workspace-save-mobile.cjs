// Exercise actual forms with a local fictional owner. Never send a request to a hosted API.
const assert=require("node:assert/strict");
module.exports=async function workspaceSaveMobile(page,base,fixture){
  assert.equal(base,"http://127.0.0.1:3000");
  assert.equal(fixture,"http://127.0.0.1:54321");
  const headers={"access-control-allow-origin":base,"access-control-expose-headers":"content-range"};
  // Use a terminal 500 on reads. The SDK can retry a 503 before the UI sees it.
  const readOutage={status:500,headers,json:{message:"Fictional unavailable read"}};
  const lostWrite={status:503,headers,json:{message:"Fictional lost response"}};
  const jobId="40000000-0000-4000-8000-000000000001";
  const jobs=fixture+"/rest/v1/jobs*";
  const getButton=(root,name)=>root.getByRole("button",{name,exact:true}).first();
  await page.setViewportSize({width:375,height:760});
  const reads=[],updates=[];
  await page.route(jobs,route=>{
    const req=route.request(),params=new URL(req.url()).searchParams;
    if(req.method()==="PATCH"){
      updates.push(Object.fromEntries(params));
      return route.fulfill({headers,json:[]});
    }
    if(req.method()==="GET"){
      reads.push(params.get("id"));
      if(reads.length===1)return route.fulfill(readOutage);
    }
    return route.fallback();
  });
  try{
    await page.goto(base+"/jobs?job="+jobId);
    const retry=getButton(page,"Retry jobs");
    await retry.waitFor();
    assert.equal(await page.getByText("No jobs here",{exact:true}).count(),0);
    await retry.click();
    await page.getByText("Fictional Navigation Job",{exact:true}).first().waitFor();
    assert.deepEqual(reads,["eq."+jobId,"eq."+jobId]);
    await getButton(page,"Edit Fictional Navigation Job").click();
    const edit=page.getByRole("dialog",{name:"Edit job"});
    await edit.getByLabel("Title *",{exact:true}).fill("Fictional job change");
    await getButton(edit,"Save").click();
    await edit.getByText(/This job changed or access was lost/).waitFor();
    assert.equal(await edit.getByLabel("Title *",{exact:true}).inputValue(),"Fictional job change");
    assert.equal(updates.length,1);
    for(const [field,value] of Object.entries({id:"eq."+jobId,status:"eq.scheduled",approval_status:"eq.pending",scheduled_date:"is.null",scheduled_time:"is.null",assigned_employee_id:"is.null"})){
      assert.equal(updates[0][field],value);
    }
    await getButton(edit,"Cancel").click();
    console.log("Targeted job loading, connection retry and stale schedule rejection passed.");
  }finally{await page.unroute(jobs)}

  for(const kind of ["employee","customer","job"]){
    const endpoint=fixture+"/rest/v1/"+kind+"s*";
    const label=kind==="job"?"New job":"Add "+kind;
    const title="Fictional interrupted "+kind;
    const writes=[],checks=[];
    let stored=[];
    await page.route(endpoint,route=>{
      const req=route.request(),params=new URL(req.url()).searchParams;
      if(req.method()==="POST"){
        const body=req.postDataJSON();
        writes.push(body);
        stored=[body].flat().map(row=>({...row,created_at:"2026-12-25T08:00:00Z",
          ...(kind==="job"?{approval_status:"pending"}:{}),
          ...(kind==="employee"?{working_start:"08:00:00",working_end:"17:00:00"}:{})}));
        return route.fulfill(lostWrite);
      }
      if(req.method()==="GET" && stored.length){
        if(params.get("id")?.startsWith("in.")){
          checks.push(Object.fromEntries(params));
          if(checks.length===1)return route.fulfill(readOutage);
        }
        return route.fulfill({headers:{...headers,"content-range":"0-"+(stored.length-1)+"/"+stored.length},json:[...stored].reverse()});
      }
      return route.fallback();
    });
    try{
      await page.setViewportSize({width:320,height:740});
      await page.goto(base+"/"+kind+"s");
      const open=getButton(page,label);
      await open.click();
      const dialog=page.getByRole("dialog",{name:label});
      const name=dialog.getByLabel(kind==="job"?"Title *":"Name *",{exact:true});
      await name.fill(title);
      const save=getButton(dialog,kind==="customer"?"Add customer":"Save");
      if(kind==="employee"){
        const rate=dialog.getByLabel("Hourly rate",{exact:true});
        await rate.fill("-5");
        await save.click();
        await dialog.getByText(/non-negative hourly rate/).waitFor();
        assert.equal(writes.length,0);
        await rate.fill("149.95");
      }
      if(kind==="job"){
        await dialog.getByLabel("Date",{exact:true}).fill("2027-01-31");
        await dialog.getByLabel("Repeat frequency").selectOption("monthly");
        await dialog.getByLabel("Number of jobs",{exact:true}).fill("3");
        assert(await dialog.getByLabel("Assigned employee",{exact:true}).isDisabled());
        assert(await dialog.getByLabel("Actual hours",{exact:true}).isDisabled());
        page.once("dialog",d=>d.accept());
      }
      assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),kind+" form is too wide at 320px");
      await save.click();
      await dialog.getByText(/Save unconfirmed/).waitFor();
      await getButton(dialog,"Keep draft & close").click();
      await open.click();
      assert.equal(await name.inputValue(),title);
      if(kind==="job"){
        assert.equal(await dialog.getByLabel("Repeat frequency").inputValue(),"monthly");
        assert.equal(await dialog.getByLabel("Number of jobs",{exact:true}).inputValue(),"3");
        await dialog.getByText(/2027-01-31 · 2027-02-28 · 2027-03-31/).waitFor();
        assert.deepEqual(stored.map(x=>x.scheduled_date),["2027-01-31","2027-02-28","2027-03-31"]);
        page.once("dialog",d=>d.accept());
      }
      await save.click();
      await dialog.waitFor({state:"hidden"});
      const buttons=page.getByRole("button",{name:"Edit "+title,exact:true});
      await buttons.first().waitFor();
      assert.equal(await buttons.count(),kind==="job"?3:1);
      const target=await buttons.first().boundingBox();
      assert(target && target.width>=44 && target.height>=44);
      assert.equal(writes.length,1);
      assert.equal(checks.length,2);
      assert.equal(new Set(stored.map(row=>row.id)).size,stored.length);
      for(const row of stored){
        assert.match(row.id,/^[a-f0-9-]{36}$/);
        assert(!("attempted" in row || "draftIds" in row || "repeatCount" in row));
        for(const check of checks){
          assert.equal(check.business_id,"eq."+row.business_id);
          assert.equal(check.user_id,"eq."+row.user_id);
          assert(check.id.includes(row.id));
        }
      }
      console.log(kind+" recovered from a lost save and a failed first check with one write at 320px.");
    }finally{await page.unroute(endpoint)}
  }
};
