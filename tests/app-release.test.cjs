const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { stampWorker } = require("../scripts/prepare-worker.cjs");

test("App-only releases update the worker without changing the offline allowlist", () => {
  const source = fs.readFileSync("public/sw.js", "utf8");
  const a = stampWorker(source, "1".repeat(40));
  const b = stampWorker(source, "2".repeat(40));
  assert.notEqual(a,b);
  assert.equal(a.slice(a.indexOf(";")),source.slice(source.indexOf(";")));
  assert.equal(stampWorker(a,"2".repeat(40)),b);
  assert.throws(()=>stampWorker(source,""));
  assert.throws(()=>stampWorker(source,'bad"release'));
  assert.throws(()=>stampWorker("", "1".repeat(40)));
});

test("Records with missing approval or payment status render without an invented label", () => {
  const src = fs.readFileSync("components/ui/StatusBadge.tsx","utf8");
  const js = ts.transpileModule(src,{fileName:"StatusBadge.tsx",compilerOptions:{
    target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX,
  }}).outputText;
  const ui = {};
  new Function("require","exports",js)(require,ui);
  for (const status of [undefined,null,"","  "]) assert.equal(ui.StatusBadge({status}),null);
  assert.equal(ui.StatusBadge({status:"in-progress"}).props.children,"in progress");
});
