// Real Supabase local-stack protocol test. Credentials and data are disposable; reject any remote target.
const fs=require("node:fs");
const {execFileSync}=require("node:child_process");
const {createClient}=require("@supabase/supabase-js");
const {randomUUID}=require("node:crypto");
const status=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
const fixturePath=process.argv[3],migrationPath=process.argv[4];
const url=status.API_URL,dbUrl=status.DB_URL;
const anon=status.ANON_KEY||status.PUBLISHABLE_KEY,service=status.SERVICE_ROLE_KEY||status.SECRET_KEY;
if(!url||!dbUrl||!anon||!service||!["127.0.0.1","localhost"].includes(new URL(url).hostname)||!["127.0.0.1","localhost"].includes(new URL(dbUrl).hostname))throw Error("Refusing non-local or incomplete stack config");
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,service,opts);
const sql=(input)=>execFileSync("psql",["-X","-q","-v","ON_ERROR_STOP=1",dbUrl],{input,stdio:["pipe","pipe","pipe"],encoding:"utf8"});
const fixture=fs.readFileSync(fixturePath,"utf8").split("\n").filter(line=>!/^create role (anon|authenticated) |^create schema auth;|^create function auth\.uid\(|^grant usage on schema auth |^create publication supabase_realtime;/.test(line)).join("\n");
sql(fixture);
sql(fs.readFileSync(migrationPath,"utf8"));
sql("notify pgrst, 'reload schema';");
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function user(role){
 const email=role+"."+randomUUID()+"@example.test";
 const password=randomUUID()+"Aa5!";
 const result=await admin.auth.admin.createUser({email,password,email_confirm:true});
 if(result.error||!result.data?.user)throw Error("Fixture identity creation failed: "+role+" "+result.error?.message);
 const client=createClient(url,anon,opts);
 const login=await client.auth.signInWithPassword({email,password});
 if(login.error||!login.data.user)throw Error("Fixture sign-in failed: "+role);
 await client.realtime.setAuth(login.data.session.access_token);
 return {id:login.data.user.id,client,role};
}
function stream(client,recipient,events) {
 let socketReady=false,changesReady=false;
 let resolveReady,rejectReady;
 const ready=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
 const timer=setTimeout(()=>rejectReady(Error("Replication readiness timed out: socket="+socketReady+", changes="+changesReady)),30000);
 function confirm(){if(socketReady&&changesReady){clearTimeout(timer);resolveReady();}}
 const channel=client.channel("leave-test-"+randomUUID()).on("system","*",payload=>{
   if(payload.extension==="postgres_changes"&&payload.status==="ok"){changesReady=true;confirm();}
 }).on("postgres_changes",{event:"INSERT",schema:"public",table:"leave_update_events",filter:"recipient_id=eq."+recipient},event=>events.push(event.new));
 channel.subscribe(state=>{
   if(state==="SUBSCRIBED"){socketReady=true;confirm();}
   else if(state==="CHANNEL_ERROR"||state==="TIMED_OUT"){clearTimeout(timer);rejectReady(Error("Subscription failed: "+state));}
 });
 return {ready,close:()=>{clearTimeout(timer);return client.removeChannel(channel)}};
}
async function until(events,predicate,msg){
 for(let i=0;i<80;i++){const found=events.find(predicate);if(found)return found;await pause(250);}
 throw Error(msg);
}
(async()=>{
 const employee=await user("employee"),manager=await user("manager"),outsider=await user("outsider");
 const business=randomUUID(),other=randomUUID(),profile=randomUUID();
 sql(`insert into businesses(id) values ('${business}'),('${other}');
 insert into business_members(business_id,user_id,role) values ('${business}','${employee.id}','employee'),('${business}','${manager.id}','manager'),('${other}','${outsider.id}','owner');
 insert into employees(id,business_id,auth_user_id,active) values ('${profile}','${business}','${employee.id}',true);
 insert into pilot.seats(n,uid,bid,enabled) values (101,'${employee.id}','${business}',true),(102,'${manager.id}','${business}',true),(103,'${outsider.id}','${other}',true);`);
 const employeeEvents=[],managerEvents=[],outsideEvents=[];
 const subscriptions=[stream(employee.client,employee.id,employeeEvents),stream(manager.client,manager.id,managerEvents),stream(outsider.client,employee.id,outsideEvents)];
 try{
  await Promise.all(subscriptions.map(s=>s.ready));
  // Capture valid local calendar dates safely beyond today.
  const date=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
  const requested=date(18),alternative=date(20);
  const request=await employee.client.rpc("request_leave",{p_business:business,p_employee:profile,p_start:requested,p_end:requested,p_type:"annual",p_note:"Fictional leave note"});
  if(request.error||!request.data)throw Error("Local employee RPC failed: "+request.error?.message);
  const req=request.data;
  const managerRead=await manager.client.from("leave_update_events").select("id,kind").eq("request_id",req);
  if(managerRead.error||managerRead.data?.filter(x=>x.kind==="pending").length!==1)throw Error("Pending recipient event is not visible through authenticated Data API");
  console.log("PASS: manager can read exactly one pending event via Data API");
  await until(managerEvents,x=>x.request_id===req&&x.kind==="pending","Manager did not receive pending Realtime event");
  const review=await manager.client.rpc("review_leave_alternative",{p_business:business,p_id:req,p_start:alternative,p_end:alternative,p_note:"Fictional alternative reason"});
  if(review.error)throw Error("Local review RPC failed: "+review.error.message);
  await until(employeeEvents,x=>x.request_id===req&&x.kind==="approved","Employee did not receive approved Realtime event");
  const row=await employee.client.from("leave_requests").select("status,start_date,end_date,original_start_date,original_end_date").eq("id",req).single();
  if(row.error||row.data?.status!=="approved"||row.data.start_date!==alternative||row.data.end_date!==alternative||row.data.original_start_date!==requested||row.data.original_end_date!==requested)throw Error("Employee did not see preserved dates via Data API");
  const cross=await outsider.client.from("leave_update_events").select("id").eq("request_id",req);
  if(cross.error||cross.data.length)throw Error("Unexpected cross-tenant Data API outcome");
  await pause(1500);
  if(outsideEvents.length!==0)throw Error("Cross-tenant Realtime event leak");
  if(employeeEvents.filter(e=>e.request_id===req&&e.kind==="approved").length!==1)throw Error("Duplicated recipient event");
  console.log("PASS: real local Supabase Auth, PostgREST and Realtime: manager received pending, employee received approved alternative, outsider denied");
  const secondDate=date(22);
  const second=await employee.client.rpc("request_leave",{p_business:business,p_employee:profile,p_start:secondDate,p_end:secondDate,p_type:"annual",p_note:"Fictional decline test"});
  if(second.error||!second.data)throw Error("Second employee request failed");
  await until(managerEvents,x=>x.request_id===second.data&&x.kind==="pending","Manager did not receive second pending event");
  const denied=await employee.client.rpc("review_leave",{p_business:business,p_id:second.data,p_action:"approved",p_note:"Fictional unauthorized review"});
  if(!denied.error)throw Error("Employee was able to approve their own request");
  const decline=await manager.client.rpc("review_leave",{p_business:business,p_id:second.data,p_action:"rejected",p_note:"Fictional staffing conflict"});
  if(decline.error)throw Error("Manager decline failed: "+decline.error.message);
  await until(employeeEvents,x=>x.request_id===second.data&&x.kind==="rejected","Employee did not receive decline event");
  const duplicate=await manager.client.rpc("review_leave",{p_business:business,p_id:second.data,p_action:"approved",p_note:"Fictional duplicate decision"});
  if(!duplicate.error)throw Error("Previously declined request accepted a second decision");
  const deniedRows=await outsider.client.from("leave_update_events").select("id").eq("request_id",second.data);
  if(deniedRows.error||deniedRows.data.length)throw Error("Decline event crossed workspace boundary");
  await pause(1000);
  if(outsideEvents.length||employeeEvents.filter(e=>e.request_id===second.data&&e.kind==="rejected").length!==1)throw Error("Duplicate or exposed decline notification");
  console.log("PASS: second real transport request, manager decline, employee notification, self-review and duplicate decision denied");

 }finally {await Promise.all(subscriptions.map(s=>s.close()));await Promise.all([employee,manager,outsider].map(u=>u.client.auth.signOut()));}
})().then(()=>process.exit(0),err=>{console.error(err.message);process.exit(1)});
