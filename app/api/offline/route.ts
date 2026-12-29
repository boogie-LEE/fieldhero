import {validAmount,taxOn,plusTax} from "@/lib/record-amounts";
import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {offlineLeaseEnd} from "@/lib/offline-lease";
export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const managers=["owner","admin","manager"];
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
function str(v:unknown,max=200){return typeof v==="string"?v.trim().slice(0,max):"";}
export async function GET(req:NextRequest){
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)return reply({error:"Sign in online first."},401);
 const requested=req.nextUrl.searchParams.get("business");
 let q=db.from("business_members").select("business_id,role").eq("user_id",user.id);
 if(requested){if(!uuid.test(requested))return reply({error:"Invalid workspace"},400);q=q.eq("business_id",requested);}
 const m=await q.order("created_at").limit(1).maybeSingle();
 if(m.error||!m.data)return reply({error:"Workspace unavailable"},403);
 const businessId=m.data.business_id,role=m.data.role,manage=managers.includes(role);
 const billing=await db.rpc("workspace_billing_status",{p_business:businessId});if(billing.error||!billing.data?.enterprise)return reply({error:"Enterprise or an active trial is required for offline access"},403);
 const expires=offlineLeaseEnd(billing.data,role);if(expires===null)return reply({error:"Offline access period has ended"},403);
 const [business,customers,jobs,quotes,invoices,desk]=await Promise.all([
 db.from("businesses").select("name,currency_code,tax_rate").eq("id",businessId).single(),
 db.from("customers").select("id,name",{count:"exact"}).eq("business_id",businessId).order("name").order("id").limit(1000),
 db.from("jobs").select("id,title,status,customer_id,scheduled_date",{count:"exact"}).eq("business_id",businessId).order("created_at",{ascending:false}).order("id").limit(1000),
 manage?db.from("quotes").select("id,quote_number,status,total,customer_id",{count:"exact"}).eq("business_id",businessId).order("id").limit(1000):Promise.resolve({data:[],error:null,count:0}),
 manage?db.from("invoices").select("id,invoice_number,status,total,amount_paid,customer_id",{count:"exact"}).eq("business_id",businessId).order("id").limit(1000):Promise.resolve({data:[],error:null,count:0}),
 // Skip the historic register on mobile. Only the current stock and staff lists are needed.
 manage?db.rpc("pilot_desk",{p:{kind:"read",business:businessId,after:Number.MAX_SAFE_INTEGER}}):Promise.resolve({data:null,error:null})
 ]);
 if([business,customers,jobs,quotes,invoices].some(x=>x.error))return reply({error:"Unable to download workspace records"},503);
 if(manage&&(desk.error||desk.data?.role!=="owner"||!Array.isArray(desk.data.products)||!Array.isArray(desk.data.employees)))
   return reply({error:"Could not refresh stock. Your existing workspace is unchanged."},503);
 const register=manage?{
   products:desk.data.products.map((i:{id:string;label:string;branch:string;sku:string;size:number;sealed:number;loose:number;rev:number;meta:{unit:string;pack:string;price:number;packPrice:number}})=>({
    id:i.id,label:i.label,branch:i.branch,sku:i.sku,size:i.size,sealed:i.sealed,loose:i.loose,rev:i.rev,
    unit:i.meta.unit,pack:i.meta.pack,price:i.meta.price,packPrice:i.meta.packPrice})),
   employees:desk.data.employees.map((e:{id:string;name:string})=>({id:e.id,name:e.name}))
 }:null;
 return reply({register,userId:user.id,businessId,role,business:business.data,customers:customers.data,jobs:jobs.data,quotes:quotes.data,invoices:invoices.data,recordCounts:{customers:customers.count,jobs:jobs.count,quotes:quotes.count,invoices:invoices.count},expires});
}
export async function POST(req:NextRequest){
 if(req.headers.get("origin")!==req.nextUrl.origin)return reply({error:"Invalid origin"},403);
 const raw=await req.text();if(raw.length>20000)return reply({error:"Draft too large"},413);
 let d;try{d=JSON.parse(raw)}catch{return reply({error:"Invalid draft"},400)}
 if(!d||!uuid.test(d.id)||!uuid.test(d.businessId)||!uuid.test(d.userId))return reply({error:"Invalid draft identity"},400);
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user||user.id!==d.userId)return reply({error:"Sign in with the original account"},401);
 const m=await db.from("business_members").select("role").eq("business_id",d.businessId).eq("user_id",user.id).maybeSingle();
 if(m.error||!m.data)return reply({error:"Current workspace permissions do not allow this submission"},403);
 const access=await db.rpc("billing_feature_allowed",{p_business:d.businessId,p_feature:"enterprise"});if(access.error||access.data!==true)return reply({error:"Enterprise or an active trial is required to synchronize. Your draft is retained."},403);
 if(d.kind==="job_status"||d.kind==="customer_name"){
 if(!uuid.test(d.target)||!d.base||!d.patch)return reply({error:"Invalid offline edit"},400);
 const result=await db.rpc("sync_offline_edit",{p_business:d.businessId,p_operation:d.id,p_kind:d.kind,p_target:d.target,p_base:d.base,p_patch:d.patch});
 if(result.error||!(result.data?.saved===true||result.data?.alreadySaved===true||result.data?.id===d.id))return reply({error:"Edit could not be confirmed. Check the current record before retrying. Draft retained."},409);
 return reply({id:d.id,saved:true,alreadySaved:result.data.alreadySaved===true});
 }
 if(!managers.includes(m.data.role))return reply({error:"Only managers can create these drafts"},403);
 if(d.kind==="register"){
  const x=d.operation;
  if(!x||!["buy","open","withdraw","waste","count","sale"].includes(x.kind)||
   !Array.isArray(x.lines)||x.lines.length!==1||!uuid.test(x.lines[0]?.item)||
   !Number.isSafeInteger(x.lines[0]?.rev)||x.lines[0].rev<0||
   (x.emp&&!uuid.test(x.emp))||(x.event&&!uuid.test(x.event)))
    return reply({error:"Invalid stock draft"},400);
  const l=x.lines[0];
  const p={kind:x.kind,id:d.id,business:d.businessId,emp:x.emp||"",event:x.event||"",note:str(x.note),
    lines:[{item:l.item,rev:l.rev,packs:l.packs,singles:l.singles,cost:l.cost}],
    cash:x.cash,card:x.card,eft:x.eft,discount:0};
  // The original operation id and revision must survive every retry, including lost responses.
  const result=await db.rpc("pilot_desk",{p});
  if(result.error||result.data?.lines?.[0]?.item!==l.item){
    const msg=result.error?.code==="P0001"?result.error.message:"Stock update unconfirmed. Draft retained.";
    return reply({error:msg},result.error?.code==="P0001"?409:503);
  }
  return reply({id:d.id,saved:true});
 }
 const table=({customer:"customers",job:"jobs",quote:"quotes",invoice:"invoices"} as Record<string,string>)[d.kind];
 if(!["customers","jobs","quotes","invoices"].includes(table))return reply({error:"Unsupported draft"},400);
 const existing=await db.from(table).select("id,user_id").eq("id",d.id).eq("business_id",d.businessId).maybeSingle();
 if(existing.error)return reply({error:"Unable to check prior submission"},503);
 if(existing.data)return existing.data.user_id===user.id?reply({id:d.id,alreadySaved:true}):reply({error:"Draft identifier conflict"},409);
 let payload:Record<string,unknown>={id:d.id,business_id:d.businessId,user_id:user.id};
 const name=str(d.name);
 if(!name)return reply({error:"A name or description is required"},400);
 if(d.kind==="customer")payload={...payload,name};
 else{
 if(!uuid.test(d.customerId))return reply({error:"Select a customer"},400);
 const c=await db.from("customers").select("id").eq("business_id",d.businessId).eq("id",d.customerId).maybeSingle();
 if(c.error||!c.data)return reply({error:"Customer is unavailable in this workspace"},409);
 if(d.kind==="job")payload={...payload,customer_id:d.customerId,title:name,description:str(d.notes,2000),status:"scheduled",approval_status:"pending",estimated_hours:0,actual_hours:0,labor_rate:0,material_cost:0};
 else{
 const amount=Number(d.amount);if(!Number.isFinite(amount)||amount<=0||amount>100000000)return reply({error:"Enter a valid amount"},400);
 if(!validAmount(amount))return reply({error:"Use at most two decimal places"},400);
 const subtotal=amount;
 const business=await db.from("businesses").select("tax_rate").eq("id",d.businessId).single();if(business.error)return reply({error:"Tax settings unavailable"},503);
 const tax=taxOn(subtotal,Number(business.data.tax_rate??0));
 if(!Number.isFinite(plusTax(subtotal,tax)))return reply({error:"Check tax settings before retrying"},409);
 const due=new Date(Date.now()+14*86400000).toISOString().slice(0,10);
 const common={...payload,customer_id:d.customerId,line_items:[{description:name,qty:1,rate:subtotal}],subtotal,tax,total:plusTax(subtotal,tax)};
 payload=d.kind==="quote"?{...common,quote_number:"Q-OFF-"+d.id,notes:str(d.notes,2000),status:"draft",valid_until:due}:{...common,invoice_number:"INV-OFF-"+d.id,status:"draft",amount_paid:0,due_date:due};
 }
 }
 const saved=await db.from(table).insert(payload).select("id").single();
 if(saved.error||saved.data?.id!==d.id)return reply({error:"Submission could not be confirmed. Check your records before retrying. Draft retained."},409);
 return reply({id:saved.data.id});
}
