// Use the signed-in fictional browser from the loopback suite.
const assert = require("node:assert/strict");
module.exports = async function firstSteps(page,base,staff=false){
  assert.equal(base,"http://127.0.0.1:3000");
  await page.goto(base+"/onboarding");
  const setup=page.getByRole("region",{name:"Getting started checklist"});
  await setup.waitFor();
  const href=async name=>setup.getByRole("link",{name,exact:true}).getAttribute("href");
  if(staff){
    assert.equal(await href("View my jobs"),"/jobs");
    assert.equal(await setup.getByRole("button",{name:/Add a customer/}).count(),0);
    console.log("Staff checklist is separate from owner progress.");
    return;
  }
  assert.equal(await href("Open business settings"),"/settings");
  await setup.getByRole("button",{name:"Mark as done",exact:true}).click();
  assert.equal(await href("Add customer"),"/customers?new=1");
  await page.reload();
  await setup.getByText("1 of 7 steps complete",{exact:true}).waitFor();
  assert.equal(await href("Add customer"),"/customers?new=1");
  await setup.getByRole("button",{name:/Schedule the work/}).click();
  assert.equal(await href("Open quotes"),"/quotes");
  assert.equal(await href("New job"),"/jobs?new=1");
  await setup.getByRole("button",{name:/Check the invoice/}).click();
  assert.equal(await href("Review draft invoices"),"/invoices?view=draft");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  console.log("First steps, direct links, checklist persistence and narrow layout passed.");
};
