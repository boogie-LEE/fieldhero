import {createClient} from "https://esm.sh/@supabase/supabase-js@2.105.0";
const reply=(status:number,data:Record<string,unknown>)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
const env=(key:string)=>Deno.env.get(key)||"";
function phone(v:string){let n=v.trim().replace(/[\s().-]/g,"");if(n.startsWith("00"))n="+"+n.slice(2);if(/^0[1-9]\d{8}$/.test(n))n="+27"+n.slice(1);return /^\+[1-9]\d{7,14}$/.test(n)?n.slice(1):null;}
async function digest(v:string){return new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)))}
async function eq(a:string,b:string){const [x,y]=await Promise.all([digest(a),digest(b)]);let n=0;for(let i=0;i<x.length;i++)n|=x[i]^y[i];return n===0}
Deno.serve(async(req)=>{
 if(req.method!=="POST")return reply(405,{error:"POST required"});
 const secret=env("FH_WHATSAPP_WORKER_SECRET");if(secret.length<32||!await eq(req.headers.get("x-worker-secret")||"",secret))return reply(403,{error:"Access denied"});
 const business=env("FH_WHATSAPP_BUSINESS_ID"),sender=env("FH_WHATSAPP_PHONE_NUMBER_ID"),token=env("FH_WHATSAPP_ACCESS_TOKEN"),version=env("FH_WHATSAPP_GRAPH_VERSION"),language=env("FH_WHATSAPP_LANGUAGE")||"en";
 const names:Record<string,string>={appointment:env("FH_WHATSAPP_APPOINTMENT_TEMPLATE"),job_completed:env("FH_WHATSAPP_COMPLETED_TEMPLATE"),invoice_issued:env("FH_WHATSAPP_INVOICE_TEMPLATE"),invoice_overdue:env("FH_WHATSAPP_OVERDUE_TEMPLATE")};
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(business)||!/^\d+$/.test(sender)||!token||!/^v\d+\.\d+$/.test(version)||!Object.values(names).every(n=>/^[a-z0-9_]+$/.test(n))||!/^[a-z]{2}(_[A-Z]{2})?$/.test(language))return reply(503,{error:"Verified sender and approved templates are not configured"});
 if(env("FH_WHATSAPP_DELIVERY_ENABLED")!=="true")return reply(503,{error:"Delivery disabled"});
 const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false,autoRefreshToken:false}});
 let accepted=0,review=0;
 for(let k=0;k<5;k++){
 const claim=await db.rpc("whatsapp_worker_claim",{p_business:business});if(claim.error)return reply(503,{error:"Queue unavailable",accepted,review});const q=claim.data;if(!q)break;
 let state="review",providerId:string|null=null;
 try{const to=phone(String(q.phone||"")),template=names[q.kind];if(!to||!template||!Array.isArray(q.parameters)||!q.parameters.every((x:unknown)=>typeof x==="string"&&x.length>0&&x.length<=300))throw Error("Invalid recipient or template");
 const payload={messaging_product:"whatsapp",to,type:"template",template:{name:template,language:{code:language},components:[{type:"body",parameters:q.parameters.map((v:string)=>({type:"text",text:v.replace(/[\r\n\t]+/g," ")}))}]}};
 const response=await fetch("https://graph.facebook.com/"+version+"/"+sender+"/messages",{method:"POST",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
 const data=await response.json();if(response.ok&&typeof data.messages?.[0]?.id==="string"){state="accepted";providerId=data.messages[0].id}
 }catch{/* No automatic retries for uncertain delivery; never log recipient or token. */}
 const result=await db.rpc("whatsapp_worker_finish",{p_business:business,p_id:q.id,p_state:state,p_provider_id:providerId});if(result.error)return reply(503,{error:"Queue reconciliation required",accepted,review});if(state==="accepted")accepted++;else review++;
 }
 return reply(200,{accepted,review});
});