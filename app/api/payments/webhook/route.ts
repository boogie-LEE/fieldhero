import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
export const runtime = "nodejs";
const MAX_BYTES=262144;
const referencePattern=/^fh-test-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export async function POST(request: Request) {
 const secret = process.env.PAYSTACK_SECRET_KEY;
 if (!secret?.startsWith("sk_test_")) return NextResponse.json({error:"Sandbox only"}, {status:503});
 const signature = request.headers.get("x-paystack-signature") || "";
 if (!/^[a-f0-9]{128}$/i.test(signature)) return NextResponse.json({error:"Invalid signature"},{status:401});
 const length=request.headers.get("content-length");
 if(length!==null&&Number(length)>MAX_BYTES)return NextResponse.json({error:"Payload too large"},{status:413});
 const chunks:Uint8Array[]=[];let size=0;
 try{
   const reader=request.body?.getReader();
   if(reader){try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel().catch(()=>{});return NextResponse.json({error:"Payload too large"},{status:413});}chunks.push(value);}}finally{reader.releaseLock();}}
 }catch{return NextResponse.json({error:"Unreadable payload"},{status:400});}
 const raw=Buffer.concat(chunks,size);
 const expected = createHmac("sha512",secret).update(raw).digest();
 if (!timingSafeEqual(expected,Buffer.from(signature,"hex"))) return NextResponse.json({error:"Invalid signature"},{status:401});
 let event;
 try { event=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw)); } catch { return NextResponse.json({error:"Invalid JSON"},{status:400}); }
 if(event?.event==="charge.success" && event.data?.domain==="test" && event.data?.status==="success" && typeof event.data?.reference==="string" && referencePattern.test(event.data.reference) && event.data?.amount===1000 && event.data?.currency==="ZAR") {
  return NextResponse.json({received:true, sandbox:true});
 }
 return NextResponse.json({error:"Billing reconciliation not enabled"},{status:503});
}
