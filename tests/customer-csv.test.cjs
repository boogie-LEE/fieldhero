const {test}=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");const ts=require("typescript");const Module=require("node:module");
const filename=require("node:path").resolve("lib/customer-csv.ts");
const m=new Module(filename,module);m._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {parseCustomerCSV:parse}=m.exports;
test("CSV handles BOM, CRLF, commas, escaped quotes and optional fields",()=>{assert.deepEqual(parse('\uFEFFname,email,phone,address\r\n"Fictional ""A""",QA@example.invalid,0810000000,"Unit 1, Test road"\r\n'),[{name:'Fictional "A"',email:'qa@example.invalid',phone:'0810000000',address:'Unit 1, Test road'}]);assert.equal(parse("name\nTest customer")[0].email,"");});
test("CSV handles multiline quoted fields",()=>assert.equal(parse('name,address\nTest,"Line one\nLine two"')[0].address,"Line one\nLine two"));
test("CSV rejects malformed, invalid and excess rows",()=>{for(const value of ['name,email\nA,invalid','name,name\nA,B','name\n"unclosed','name\n"A"x','name,email\nA','email\nqa@example.invalid',"name\n"+Array(201).fill("Test").join("\n")])assert.throws(()=>parse(value));});
