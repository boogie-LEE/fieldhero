import {createClient} from "npm:@supabase/supabase-js@2.105.0";
import webpush from "npm:web-push@3.6.7";
const origin="https://fieldhero-drab.vercel.app";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store","Content-Type":"application/json"};
const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function endpointOK(endpoint:unknown):endpoint is string{
 if(typeof endpoint!=="string"||endpoint.length>2048)return false;
 try{const u=new URL(endpoint);return u.protocol==="https:"&&!u.port&&!u.username&&!u.password&&!u.hash&&["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"].includes(u.hostname)&&u.pathname.length>1}catch{return false}
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const token=req.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
 if(!token)return reply({error:"Sign in required"},401);
 try{
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
 const u=await db.auth.getUser(token);if(u.error||!u.data.user)return reply({error:"Sign in required"},401);
 const user=u.data.user.id;
 const raw=await req.text();if(raw.length>6000)return reply({error:"Request too large"},413);
 let d;try{d=JSON.parse(raw)}catch{return reply({error:"Invalid request"},400)}
 if(!d||typeof d!=="object")return reply({error:"Invalid request"},400);
 if(d.action==="unsubscribe"){
 if(!endpointOK(d.endpoint))return reply({error:"Invalid device"},400);
 const r=await db.from("announcement_push_devices").delete().eq("endpoint",d.endpoint).eq("user_id",user);
 if(r.error)throw r.error;return reply({ok:true});
 }
 if(typeof d.business!=="string"||!uuid.test(d.business))return reply({error:"Invalid workspace"},400);
 const m=await db.from("business_members").select("role").eq("business_id",d.business).eq("user_id",user).maybeSingle();
 if(m.error||!m.data)return reply({error:"Access denied"},403);
 if(!["key","subscribe","dispatch"].includes(d.action))return reply({error:"Unsupported action"},400);
 if(d.action==="dispatch"&&!["owner","admin","manager"].includes(m.data.role))return reply({error:"Access denied"},403);
 let keys=await db.from("announcement_push_keys").select("public_key,private_key").eq("id",1).maybeSingle();
 if(keys.error)throw keys.error;
 if(!keys.data){const generated=webpush.generateVAPIDKeys();const r=await db.from("announcement_push_keys").upsert({id:1,public_key:generated.publicKey,private_key:generated.privateKey},{onConflict:"id",ignoreDuplicates:true});if(r.error)throw r.error;keys=await db.from("announcement_push_keys").select("public_key,private_key").eq("id",1).single();if(keys.error||!keys.data)throw Error("Key unavailable")}
 if(d.action==="key")return reply({publicKey:keys.data.public_key});
 if(d.action==="subscribe"){
 const sub=d.subscription;
 if(!endpointOK(sub?.endpoint)||typeof sub?.keys?.p256dh!=="string"||!/^[A-Za-z0-9_-]{87}$/.test(sub.keys.p256dh)||typeof sub?.keys?.auth!=="string"||!/^[A-Za-z0-9_-]{22}$/.test(sub.keys.auth))return reply({error:"Unsupported or invalid browser subscription"},400);
 const count=await db.from("announcement_push_devices").select("endpoint",{count:"exact",head:true}).eq("user_id",user).neq("endpoint",sub.endpoint);
 if(count.error||Number(count.count)>=5)return reply({error:"Device limit reached. Disable an existing device first."},409);
 const r=await db.from("announcement_push_devices").upsert({endpoint:sub.endpoint,business_id:d.business,user_id:user,p256dh:sub.keys.p256dh,auth_secret:sub.keys.auth},{onConflict:"endpoint"});
 if(r.error)throw r.error;return reply({ok:true});
 }
 if(typeof d.announcement!=="string"||!uuid.test(d.announcement))return reply({error:"Invalid announcement"},400);
 const claim=await db.rpc("claim_announcement_push",{p_user:user,p_business:d.business,p_announcement:d.announcement});
 if(claim.error)return reply({error:"Announcement unavailable or access denied"},403);
 if(!claim.data)return reply({error:"Delivery already attempted"},409);
 const rows=await db.from("announcement_push_devices").select("endpoint,p256dh,auth_secret",{count:"exact"}).eq("business_id",d.business).neq("user_id",user).limit(200);
 if(rows.error)throw rows.error;
 let accepted=0,failed=0;
 const devices=rows.data||[];
 for(let i=0;i<devices.length;i+=10)await Promise.all(devices.slice(i,i+10).map(async s=>{
 if(!endpointOK(s.endpoint)){failed++;return}
 try{await webpush.sendNotification({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth_secret}},JSON.stringify({type:"announcement"}),{vapidDetails:{subject:origin,publicKey:keys.data!.public_key,privateKey:keys.data!.private_key},TTL:300,timeout:5000});accepted++}
 catch(e){failed++;const code=(e as {statusCode?:number}).statusCode;if(code===404||code===410)await db.from("announcement_push_devices").delete().eq("endpoint",s.endpoint).eq("p256dh",s.p256dh).eq("auth_secret",s.auth_secret)}
 }));
 return reply({accepted,failed,notAttempted:Math.max(0,Number(rows.count||0)-devices.length)});
 }catch{return reply({error:"Notification service unavailable"},503)}
});