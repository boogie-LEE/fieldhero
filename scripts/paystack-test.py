"""Run locally. Paystack sandbox only; never enter a live key or real card.
Initializes and verifies a R10 test transaction; does not activate any FieldHero workspace.
"""
import argparse,getpass,json,re,urllib.request,urllib.error,uuid
from urllib.parse import quote,urlparse
p=argparse.ArgumentParser();p.add_argument("action",choices=["initialize","verify"]);p.add_argument("--email");p.add_argument("--reference");args=p.parse_args()
key=getpass.getpass("Paystack TEST secret key (local only): ").strip()
if not key.startswith("sk_test_"):raise SystemExit("Refusing non-test key.")
def call(path,body=None):
    req=urllib.request.Request("https://api.paystack.co"+path,headers={"Authorization":"Bearer "+key,"Content-Type":"application/json"},data=json.dumps(body).encode() if body else None)
    try:
        with urllib.request.urlopen(req,timeout=20) as r:result=json.load(r)
    except urllib.error.HTTPError as e:raise SystemExit("Paystack sandbox HTTP "+str(e.code)) from None
    if not result.get("status"):raise SystemExit("Paystack sandbox request failed")
    return result["data"]
if args.action=="initialize":
    if not args.email or "@" not in args.email:raise SystemExit("Supply an authorized test email.")
    ref="fh-test-"+str(uuid.uuid4())
    d=call("/transaction/initialize",{"email":args.email,"amount":1000,"currency":"ZAR","reference":ref,"channels":["card"]})
    url=d["authorization_url"];u=urlparse(url)
    if d["reference"]!=ref or u.scheme!="https" or u.netloc!="checkout.paystack.com":raise SystemExit("Unexpected checkout result")
    print("Sandbox reference:",ref);print("Open test checkout:",url);print("Use Paystack's South Africa test card details only. Verify reference after checkout.")
else:
    if not args.reference or not re.fullmatch(r"fh-test-[a-f0-9-]{36}",args.reference):raise SystemExit("Invalid test reference")
    d=call("/transaction/verify/"+quote(args.reference,safe=""))
    if d.get("domain")!="test" or d.get("status")!="success" or d.get("reference")!=args.reference or d.get("currency")!="ZAR" or d.get("amount")!=1000:raise SystemExit("Test transaction not verified")
    print("Verified successful R10 sandbox transaction; no FieldHero entitlement changed.")
