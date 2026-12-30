// Exercise the main login only. Intercept the beta document in memory before it can leave this browser.
const assert = require("node:assert/strict");
const { devices } = require("playwright");

module.exports = async function betaLogin(browser, base) {
  assert.equal(base, "http://127.0.0.1:3000");
  const ctx = await browser.newContext({ ...devices["iPhone 13 Mini"], serviceWorkers: "block" });
  const target = "https://fieldhero-pilot-14d.vercel.app/login";
  const requests = [];
  const unexpected = [];
  try {
    await ctx.route(/^https?:/, route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === base && req.method() === "GET") return route.continue();
      if (url.origin + url.pathname === target && !url.search && req.isNavigationRequest()) {
        requests.push([req.method(), req.postData()]);
        return route.fulfill({ contentType: "text/html", body: "<main>Local beta stand-in</main>" });
      }
      unexpected.push(url.origin + url.pathname);
      return route.abort();
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const email = page.getByLabel("Email", { exact: true });
    const password = page.getByLabel("Password", { exact: true });
    const next = page.getByRole("button", { name: "Continue to private beta" });
    await page.goto(base + "/login");
    await password.fill("fictional-only");
    for (let i = 1; i <= 20; i++) {
      const code = String(i).padStart(2, "0");
      await email.fill("PILOT" + code + "@FIELDHERO.EXAMPLE");
      await next.waitFor();
      assert.equal(await password.count(), 0);
      assert((await page.getByRole("status").innerText()).includes("T" + code));
    }
    for (const invalid of ["00", "2", "21", "02x"]) {
      await email.fill("pilot" + invalid + "@fieldhero.example");
      assert.equal(await next.count(), 0);
      assert.equal(await password.count(), 0);
    }
    await email.fill("owner@example.invalid");
    assert.equal(await password.inputValue(), "");
    await email.fill("pilot02@fieldhero.example");
    await next.tap();
    await page.waitForURL(target + "#tester=T02");
    assert.equal(page.url(), target + "#tester=T02");
    assert.deepEqual(requests, [["GET", null]]);
    assert.deepEqual(unexpected, []);
    console.log("All 20 tester emails selected private sign-in. T02 reached the local stand-in without credentials.");
  } finally {
    await ctx.close();
  }
};
