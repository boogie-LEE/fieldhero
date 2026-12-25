// Local CI-only fake API. Never expose it publicly or use real credentials.
const http=require("node:http");const {randomUUID}=require("node:crypto");
const owner="10000000-0000-4000-8000-000000000001",staff="10000000-0000-4000-8000-000000000002",business="20000000-0000-4000-8000-000000000001",customer="30000000-0000-4000-8000-000000000001",job="40000000-0000-4000-8000-000000000001";
let authUnavailable=false;
const counts={};const b64=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const user=id=>({id,aud:"authenticated",role:"authenticated",email:id===owner?"owner@example.invalid":"staff@example.invalid",app_metadata:{provider:"email",providers:["email"]},user_metadata:{},created_at:"2026-12-01T08:00:00Z",email_confirmed_at:"2026-12-01T08:00:00Z",confirmed_at:"2026-12-01T08:00:00Z",updated_at:"2026-12-01T08:00:00Z",identities:[]});
const session=id=>{const exp=Math.floor(Date.now()/1000)+3600;return {access_token:b64({alg:"HS256",typ:"JWT"})+"."+b64({sub:id,role:"authenticated",aud:"authenticated",exp,iat:exp-3600,session_id:"50000000-0000-4000-8000-000000000001"})+"."+Buffer.from("fictional-ci-signature").toString("base64url"),token_type:"bearer",expires_in:3600,expires_at:exp,refresh_token:"fixture-"+id,user:user(id)}};
const employees=[];
const customers=[{id:customer,business_id:business,user_id:owner,name:"Fictional Navigation Customer",email:"customer@example.invalid",created_at:"2026-12-01T08:00:00Z",whatsapp_opt_in:false}];
const pictures=new Map();
const jobs=[{id:job,business_id:business,user_id:owner,customer_id:customer,title:"Fictional Navigation Job",status:"scheduled",approval_status:"pending",estimated_hours:2,actual_hours:0,labor_rate:500,material_cost:0,created_at:"2026-12-01T08:00:00Z"}];
const quote={id:"60000000-0000-4000-8000-000000000001",business_id:business,user_id:owner,customer_id:customer,quote_number:"QA-QUOTE-001",line_items:[{description:"Sample",qty:1,rate:100}],subtotal:100,tax:0,total:100,status:"draft",created_at:"2026-12-01T08:00:00Z"};
const invoice={...quote,id:"70000000-0000-4000-8000-000000000001",invoice_number:"QA-INVOICE-001",amount_paid:0,status:"unpaid"};
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1:54321");
 res.setHeader("access-control-allow-origin","http://127.0.0.1:3000");res.setHeader("access-control-allow-methods","GET,POST,HEAD,PATCH,DELETE,OPTIONS");res.setHeader("access-control-allow-headers",req.headers["access-control-request-headers"]||"authorization,apikey,content-type,x-client-info");res.setHeader("access-control-expose-headers","content-range,content-type");res.setHeader("content-type","application/json");
 const send=(x,status=200)=>{res.statusCode=status;res.end(JSON.stringify(x))};
 if(req.method==="OPTIONS"){res.statusCode=204;return res.end();}
 if(u.pathname==="/__counts")return send(counts);
 if(u.pathname==="/__auth_outage"&&req.method==="POST"){authUnavailable=u.searchParams.get("enabled")==="1";return send({authUnavailable});}
 const path=u.pathname;counts[path]=(counts[path]||0)+1;
 const chunks=[];for await(const c of req)chunks.push(c);let body={};try{body=JSON.parse(Buffer.concat(chunks).toString()||"{}")}catch{}
 let id;try{id=JSON.parse(Buffer.from((req.headers.authorization||"").split(".")[1],"base64url").toString()).sub}catch{}
 if(path==="/auth/v1/token"){const target=body.email==="staff@example.invalid"?staff:owner;return send(session(target));}
 if(path==="/auth/v1/user"&&authUnavailable)return send({message:"Fictional auth unavailable"},503);
 if(path==="/auth/v1/user")return id===owner||id===staff?send(user(id)):send({msg:"Invalid fixture session"},401);
 if(path==="/auth/v1/logout"){res.statusCode=204;return res.end();}
 if(![owner,staff].includes(id))return send({message:"Fixture authentication required"},401);
 await new Promise(r=>setTimeout(r,120));
 const manager=id===owner, role=manager?"owner":"employee";
 if(path.endsWith("/rpc/workspace_billing_status"))return send({status:manager?"internal_testing":"active",internal_testing:manager,plan:"enterprise",paid_plan:manager?null:"enterprise",period_end:manager?null:"2027-01-01T00:00:00Z",trial_ends_at:null,active:true,employee_limit:null,staff_count:2,pro:true,enterprise:true});
 if(path.endsWith("/rpc/workspace_dashboard_summary"))return send({jobs:manager?1:0,customers:manager?1:0,revenue:0,outstanding:manager?100:0,recentJobs:manager?jobs:[]});
 if(path.endsWith("/rpc/workspace_financial_summary")){
   if(!manager||body.p_business!==business)return send({message:"Financial reports require manager access",code:"42501"},403);
   return send({invoice_count:1,invoiced:100,received:20,outstanding:80,quote_count:1,quoted:100,job_count:jobs.length,active_jobs:jobs.length,completed_jobs:0,estimated_revenue:1000,materials:0,payment_count:1,recorded_payments:10,expense_count:0,expenses:0,affected_invoices:1,reconciliation_net:10,reconciliation_absolute:10});
 }
 if(path.endsWith("/rpc/announcement_inbox"))return send({items:[],unread:0});
 if(path.endsWith("/rpc/subscription_owner_overview"))return send({status:manager?"internal_testing":"active",period_end:manager?null:"2027-01-01T00:00:00Z",failure_at:null,change:null,linked:false});
 if(path.endsWith("/rpc/is_platform_admin"))return send(false);
 if(path.endsWith("/rpc/billing_feature_allowed"))return send(manager&&body.p_business===business&&body.p_feature==="enterprise");
 if(path.includes("/rpc/"))return send(null);
 const prefix="/storage/v1/object/job-photos/";
 const signPrefix="/storage/v1/object/sign/job-photos/";

 if(path.startsWith(prefix)&&req.method==="POST"){
   const key=path.slice(prefix.length);
   if(!manager||!key.startsWith(business+"/"+job+"/"))return send({},403);
   pictures.set(key,true);return send({Key:"job-photos/"+key});
 }
 if(path.startsWith(signPrefix)&&req.method==="POST"){
   const key=path.slice(signPrefix.length);
   if(!manager||!pictures.has(key))return send({},404);
   return send({signedURL:"/object/sign/job-photos/"+key+"?token=fictional"});
 }
 if(path==="/rest/v1/jobs"&&req.method==="PATCH"){
   const field=Object.keys(body)[0];
   if(!manager||u.searchParams.get("business_id")!=="eq."+business||u.searchParams.get("id")!=="eq."+job||!["before_photo_url","after_photo_url"].includes(field)||!pictures.has(body[field]))return send({},403);
   jobs[0][field]=body[field];return send([{id:job}]);
 }
 if(path==="/rest/v1/jobs"&&req.method==="POST"){if(!manager||!Array.isArray(body)||body.length<2||body.length>12||body.some(x=>x.business_id!==business||x.user_id!==owner||x.customer_id!==customer||x.assigned_employee_id!==null||x.actual_hours!==0||x.status!=="scheduled"||x.auto_invoice!==false))return send({message:"Invalid fictional repeat series"},403);
   if(body.some(x=>!x.id||jobs.some(j=>j.id===x.id))||new Set(body.map(x=>x.id)).size!==body.length)return send({message:"Missing or duplicate job ID",code:"23505"},409);
   const created=body.map(x=>({...x,created_at:new Date().toISOString(),approval_status:"pending"}));
   jobs.push(...created);return send(created,201);
 }
 if(path==="/rest/v1/invoices"&&req.method==="PATCH"){
   if(!manager||u.searchParams.get("business_id")!=="eq."+business||u.searchParams.get("id")!=="eq."+invoice.id||u.searchParams.get("total")!=="eq.100"||u.searchParams.get("amount_paid")!=="eq.0")return send({message:"Unscoped or stale fictional invoice update"},400);
   // Simulate RLS/concurrent deletion: successful request, zero rows affected.
   return send(String(req.headers.accept).includes("vnd.pgrst.object+json")?null:[]);
 }
 if(["/rest/v1/customers","/rest/v1/employees"].includes(path)&&["POST","PATCH"].includes(req.method)){
   const records=path.endsWith("/customers")?customers:employees;
   if(!manager||!body.name?.startsWith("Fixture new "))return send({message:"Invalid fixture record"},403);
   let record;
   if(req.method==="POST"){
     if(body.business_id!==business||body.user_id!==owner)return send({message:"Wrong workspace"},403);
     if(body.id&&records.some(r=>r.id===body.id))return send({message:"Duplicate fixture ID"},409);
     record={...body,id:body.id||randomUUID(),created_at:new Date().toISOString()};
     records.push(record);
   }else{
     if(u.searchParams.get("business_id")!=="eq."+business)return send({message:"Wrong workspace"},403);
     record=records.find(row=>"eq."+row.id===u.searchParams.get("id"));
     if(!record||body.name.endsWith("missing"))return send([]);
     Object.assign(record,body);
   }
   return send(String(req.headers.accept).includes("vnd.pgrst.object+json")?record:[record]);
 }
 let rows=[];
 if(path.endsWith("/business_members"))rows=[{business_id:business,role}];
 else if(path.endsWith("/businesses"))rows=[{id:business,name:"Fictional Navigation Workspace",currency_code:"ZAR",tax_rate:0,tax_label:"VAT"}];
 else if(path.endsWith("/employees"))rows=manager?employees:[];
 else if(path.endsWith("/customers"))rows=manager?customers:[];
 else if(path.endsWith("/jobs"))rows=manager?jobs:[];
 else if(path.endsWith("/quotes"))rows=manager?[quote]:[];
 else if(path.endsWith("/invoices"))rows=manager?[invoice]:[];
 if(["/rest/v1/customers","/rest/v1/jobs","/rest/v1/quotes","/rest/v1/invoices","/rest/v1/employees"].includes(path)&&u.searchParams.get("business_id")!=="eq."+business)return send({message:"Fixture requires explicit workspace scope"},400);
 for(const [key,value] of u.searchParams){if(key==="id"&&value.startsWith("eq."))rows=rows.filter(row=>row.id===value.slice(3));if(value.startsWith("ilike.")&&["name","title","quote_number","invoice_number","email","phone","address"].includes(key)){const term=value.slice(6).replace(/^%|%$/g,"").toLowerCase();rows=rows.filter(row=>String(row[key]||"").toLowerCase().includes(term));}}
 const total=rows.length;const offset=Number(u.searchParams.get("offset")||0),limit=Number(u.searchParams.get("limit")||total);rows=rows.slice(offset,offset+limit);
 res.setHeader("content-range",rows.length?offset+"-"+(offset+rows.length-1)+"/"+total:"*/"+total);
 return send(String(req.headers.accept).includes("vnd.pgrst.object+json")?(rows[0]||null):rows);
});
server.listen(54321,"127.0.0.1",()=>console.log("Fictional local Supabase fixture ready"));
