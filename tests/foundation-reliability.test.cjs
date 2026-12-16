const {test}=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");
const read=p=>fs.readFileSync(p,"utf8");
test("financial aggregates and reconciliation are invoker-scoped and additive",()=>{
 const sql=read("supabase/migrations/20261216100849_foundation_financial_summary_and_access_performance.sql");
 for(const requirement of ["SECURITY INVOKER","public.can_manage_business(p_business)","public.billing_feature_allowed(p_business,'pro')","Africa/Johannesburg","WHERE i.business_id=p_business","WHERE business_id=p_business","sum(abs(difference))","FROM PUBLIC, anon, authenticated"])assert(sql.includes(requirement),requirement);
 assert.doesNotMatch(sql,/\b(?:insert into|update|delete from)\s+(?:public\.)?(?:invoice_payment_history|invoices|business_subscriptions|owner_testing_entitlements)\b/i);
 const page=read("app/reports/page.tsx");assert.match(page,/workspace_financial_summary/);assert.match(page,/!completeDetails/);assert.match(page,/All-time payment reconciliation/);assert.match(page,/T00:00:00\+02:00/);
});
test("related workflow links preserve route and plan gates",()=>{
 const shell=read("components/AppShell.tsx");for(const p of ["/checklists","/signatures","/analytics","/employee-performance","/scanner","/live-gps","/messages","/whatsapp-notifications"])assert(shell.includes(p));
 assert.match(shell,/relatedGroups/);assert.match(shell,/Related workspace tools/);assert.match(shell,/featureForPage\(n.href\)/);
 assert.doesNotMatch(read("app/finance/page.tsx"),/platform_statistics/);
});
