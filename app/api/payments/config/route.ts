import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
export const dynamic="force-dynamic";
function checkout(raw:string|undefined){
 try{const u=new URL(raw||"");return u.origin==="https://paystack.com"&&/^\/pay\/[a-zA-Z0-9_-]+\/?$/.test(u.pathname)&&!u.username&&!u.password&&!u.search&&!u.hash?u.href:null;}catch{return null;}
}
export async function GET(){
 const headers={"Cache-Control":"private, no-store"};
 const db=await createClient();const {data:{user}}=await db.auth.getUser();
 if(!user)return NextResponse.json({error:"Sign in first"},{status:401,headers});
 const {data:member,error}=await db.from("business_members").select("role").eq("user_id",user.id).in("role",["owner","admin"]).limit(1).maybeSingle();
 if(error||!member)return NextResponse.json({error:"Owner or admin access required"},{status:403,headers});
 const enabled=process.env.FIELDHERO_LIVE_BILLING==="true";
 const links={starter:checkout(process.env.PAYSTACK_STARTER_URL),pro:checkout(process.env.PAYSTACK_PRO_URL),enterprise:checkout(process.env.PAYSTACK_ENTERPRISE_URL)};
 return NextResponse.json({mode:enabled?"live":"test",ready:enabled&&Object.values(links).every(Boolean),links:enabled&&Object.values(links).every(Boolean)?links:{}},{headers});
}
