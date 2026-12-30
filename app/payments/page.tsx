"use client";
import Link from "next/link";
import {useBusinessRole} from "@/lib/business-context";
export default function PaymentsPage(){const role=useBusinessRole();if(role==="loading")return <p>Loading...</p>;if(!["owner","admin"].includes(role))return <p>Owner or admin access required.</p>;return <div className="space-y-5"><h1 className="text-2xl font-bold">Payments</h1><section className="card p-6 space-y-4"><h2 className="font-semibold">FieldHero subscriptions</h2><p>Check your beta access and compare plans. No charges are made in this workspace.</p><Link className="btn-primary" href="/subscriptions">View access</Link><p className="text-sm text-slate-500"><Link className="underline" href="/finance#payment-history">Invoice payment history</Link></p></section></div>}
