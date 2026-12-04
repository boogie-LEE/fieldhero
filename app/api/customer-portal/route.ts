import {NextRequest,NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {createClient} from "@/lib/supabase/server";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store, private","Referrer-Policy":"no-referrer"}});
export async function POST(req:NextRequest){
 if(req.headers.get("origin")!==req.nextUrl.origin)return reply({error:"Invalid origin"},403);
 const raw=await req.text();if(raw.length>1024)return reply({error:"Invalid request"},400);
 let token:unknown;try{token=JSON.parse(raw).token}catch{return reply({error:"Invalid request"},400)}
 if(typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token))return reply({error:"Invalid access link"},400);
 const db=await createClient();
 const {data,error}=await db.rpc("customer_portal_view",{p_hash:createHash("sha256").update(token).digest("hex")});
 if(error)return reply({error:"Portal temporarily unavailable"},503);
 if(!data)return reply({error:"This link is expired or revoked. Request a new link from the business."},404);
 return reply(data);
}
