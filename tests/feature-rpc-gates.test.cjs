const {test}=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");
test("server-side plan gate migration preserves existing function definitions and checks all targeted writes",()=>{
 const sql=fs.readFileSync("supabase/migrations/20261216101447_enforce_existing_feature_gates_on_mutation_rpcs.sql","utf8");
 for(const p of ["accept_quote_in_person","adjust_inventory","archive_inventory_item","create_customer_portal_link","review_timesheet","assign_checklist","create_checklist_template","review_checklist","publish_announcement","read_announcement","employee_update_job_status","employee_set_job_photo"]) assert(sql.includes("public."+p+"("),p);
 assert.match(sql,/billing_feature_allowed/);assert.match(sql,/Unexpected guard/);assert.match(sql,/pg_get_functiondef/);assert.doesNotMatch(sql,/\b(?:UPDATE|INSERT INTO|DELETE FROM)\s+(?:fieldhero_private\.)?owner_testing_entitlements/i);
});
