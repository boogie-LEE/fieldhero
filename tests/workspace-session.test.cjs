// Drive the real workspace effect with fictional auth events and delayed reads.
// No hosted client, account credentials or stored session.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),ts=require("typescript");
const {setTimeout:delay}=require("node:timers/promises");
const source=ts.transpileModule(fs.readFileSync("lib/use-workspace.tsx","utf8"),{
  fileName:"use-workspace.tsx",
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
}).outputText;

function mount(){
  const reads=[],memberships=[],shown=[];
  let emit,stop,slot=0;
  const hooks={
    createContext:value=>value,useContext:value=>value,useMemo:make=>make(),
    useState:initial=>[initial,slot++===0?value=>shown.push(value?.userId??null):()=>{}],
    useEffect:effect=>{stop=effect()},
  };
  const db={
    auth:{
      getUser:()=>new Promise(resolve=>reads.push(id=>resolve({data:{user:id?{id}:null}}))),
      onAuthStateChange:cb=>{emit=(event,id)=>cb(event,id?{user:{id}}:null);return {data:{subscription:{unsubscribe(){}}}}},
    },
    from(table){
      let key;
      return {
        select(){return this},eq(_,id){key=id;return this},order(){return this},limit(){return this},
        async maybeSingle(){
          assert.equal(table,"business_members");
          memberships.push(key);
          return {data:{role:"owner",business_id:"business-"+key}};
        },
        async single(){return {data:{name:key,currency_code:"ZAR",industry:"service"}}},
      };
    },
  };
  const ui={},deps={"react":hooks,"react/jsx-runtime":{},"@/lib/supabase/client":{createClient:()=>db}};
  new Function("exports","require","window",source)(ui,name=>deps[name],new EventTarget());
  ui.useWorkspace();
  return {reads,memberships,shown,emit,stop};
}
test("An overlapping initial sign-in does not restart membership loading",async()=>{
  const x=mount();
  x.emit("SIGNED_IN","first");
  x.emit("SIGNED_IN","first");
  x.reads[0]("first");
  await delay(10);
  assert.equal(x.reads.length,1);
  assert.deepEqual(x.memberships,["first"]);
  assert.deepEqual(x.shown,["first"]);
  x.stop();
});
test("Switching identity during startup discards the stale result before rendering",async()=>{
  const x=mount();
  x.emit("SIGNED_IN","second");
  x.reads[0]("first");
  await delay(12);
  assert.equal(x.reads.length,2);
  assert.deepEqual(x.shown,[]);
  x.reads[1]("second");
  await delay(0);
  assert.deepEqual(x.shown,["second"]);
  x.emit("SIGNED_OUT");
  assert.equal(x.shown.at(-1),null);
  x.stop();
});
test("An in-flight lookup cannot reopen a workspace after sign-out or unmount",async()=>{
  for(const end of ["signout","unmount"]){
    const x=mount();
    x.emit("SIGNED_IN","first");
    if(end==="signout")x.emit("SIGNED_OUT");else x.stop();
    x.reads[0]("first");
    await delay(10);
    assert.equal(x.reads.length,1);
    assert.deepEqual(x.shown.filter(Boolean),[]);
    if(end==="signout")x.stop();
  }
});
