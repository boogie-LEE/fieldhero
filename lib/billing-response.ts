import type {BillingStatus} from "./billing-plans";
// Malformed responses must not grant access or be mistaken for verified billing status.
export function isBillingStatus(value:unknown):value is BillingStatus{
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const b=value as Record<string,unknown>;
 const nonNegative=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
 const optionalText=(v:unknown)=>v===null||typeof v==="string";
 return typeof b.status==="string"&&typeof b.active==="boolean"&&typeof b.pro==="boolean"&&typeof b.enterprise==="boolean"&&
  (b.active||(!b.pro&&!b.enterprise))&&nonNegative(b.staff_count)&&(b.employee_limit===null||nonNegative(b.employee_limit))&&
  optionalText(b.plan)&&optionalText(b.paid_plan)&&optionalText(b.trial_ends_at)&&optionalText(b.period_end)&&
  (b.internal_testing===undefined||typeof b.internal_testing==="boolean");
}
