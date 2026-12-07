import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
export const dynamic="force-dynamic";
export async function GET(){const headers={"Cache-Control":"private, no-store"};const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)return NextResponse.json({error:"Sign in first"},{status:401,headers});const {data}=await db.from("business_members").select("role").eq("user_id",user.id).in("role",["owner","admin"]).limit(1).maybeSingle();if(!data)return NextResponse.json({error:"Owner or admin access required"},{status:403,headers});return NextResponse.json({mode:"live",ready:false,links:{},message:"Use the authenticated subscription-billing service to verify live plan availability."},{headers})}
