import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
export const runtime = "nodejs";
export async function POST(request: Request) {
 const secret = process.env.PAYSTACK_SECRET_KEY;
 if (!secret?.startsWith("sk_test_")) return NextResponse.json({error:"Sandbox only"}, {status:503});
 const signature = request.headers.get("x-paystack-signature") || "";
 if (!/^[a-f0-9]{128}$/i.test(signature)) return NextResponse.json({error:"Invalid signature"},{status:401});
 const raw = await request.text();
 if (Buffer.byteLength(raw)>262144) return NextResponse.json({error:"Payload too large"},{status:413});
 const expected = createHmac("sha512",secret).update(raw).digest();
 if (!timingSafeEqual(expected,Buffer.from(signature,"hex"))) return NextResponse.json({error:"Invalid signature"},{status:401});
 let event;
 try { event=JSON.parse(raw); } catch { return NextResponse.json({error:"Invalid JSON"},{status:400}); }
 if(event?.event==="charge.success" && event.data?.domain==="test" && /^fh-test-[a-f0-9-]{36}$/.test(event.data?.reference || "") && event.data?.amount===1000 && event.data?.currency==="ZAR") {
  return NextResponse.json({received:true, sandbox:true});
 }
 // Do not acknowledge billing events until durable reconciliation is implemented.
 return NextResponse.json({error:"Billing reconciliation not enabled"},{status:503});
}
