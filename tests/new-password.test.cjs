const {test}=require("node:test");
const assert=require("node:assert/strict");
const ts=require("typescript"),fs=require("node:fs");
const target={};
const code=fs.readFileSync("lib/new-password.ts","utf8");
new Function("exports",ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(target);
test("new passwords reject simple patterns and the account email without remote lookups",()=>{
 for(const v of ["aaaaaaaaaaaa","AbC-AbC-AbC-AbC","FieldHero2026!","pAssword1234!","               "])assert.equal(target.predictablePassword(v),true);
 assert.equal(target.predictablePassword("OWNER@example.invalid","owner@example.invalid"),true);
 assert.equal(target.predictablePassword("fictional-pond blue 328"),false);
 assert.equal(target.predictablePassword("a longer fictional ጤና 🌿 sentence"),false);
});
