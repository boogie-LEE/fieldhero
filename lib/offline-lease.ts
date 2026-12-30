/** The private testing allowance is supplied only by the authenticated billing RPC. Local snapshots are never permanent. */
export function offlineLeaseEnd(billing:{active?:boolean;enterprise?:boolean;internal_testing?:boolean;status?:string;period_end?:string|null;trial_ends_at?:string|null}, role:string, now=Date.now()):number|null{
 if(!billing.active||!billing.enterprise)return null;
 const maximum=now+8*3600000;
 if(role==="owner"&&billing.internal_testing===true&&billing.status==="internal_testing")return maximum;
 // A pending or expired trial can still carry an unrelated period_end.
 const trial=billing.status==="trial"||billing.status==="trialing";
 const deadline=trial?billing.trial_ends_at:billing.period_end;
 const period=Date.parse(deadline||"");
 return Number.isFinite(period)&&period>now?Math.min(maximum,period):null;
}
