export const billingPlans = [
 {id:"starter",name:"Starter",monthlyCents:19900,employeeLimit:5,features:["Up to 5 employees","Customers, jobs and basic scheduling","Quotations, invoices and printable PDFs","Company announcements and in-app reminders","Account security and team access","Job checklists and inspections","Business branding and support centre"]},
 {id:"pro",name:"Pro",monthlyCents:49900,employeeLimit:15,features:["Everything in Starter","Up to 15 employees","Inventory and stock movements","Employee timesheets and approvals","Advanced weekly scheduling","Financial reports and business analytics","Customer portal and quote signatures","GPS attendance and optional foreground live shift sharing, company messaging and leave","QR and barcode lookup"]},
 {id:"enterprise",name:"Enterprise",monthlyCents:99900,employeeLimit:null,features:["Everything in Pro","No plan-imposed employee limit","Encrypted offline workspace and draft synchronization","Company device push notifications","Gemini generation (administrator-only fictional testing)","Private business assistant, quotation calculator, scheduling checks and saved drafts"]},
] as const;
export type BillingPlanId = typeof billingPlans[number]["id"];
export type BillingStatus={status:string;internal_testing?:boolean;plan:BillingPlanId|"trial"|null;paid_plan:string|null;trial_ends_at:string|null;period_end:string|null;active:boolean;employee_limit:number|null;staff_count:number;pro:boolean;enterprise:boolean};
export const proPages=["/messages","/leave","/scanner","/schedule","/analytics","/inventory","/timesheets","/live-gps","/portal-management","/signatures","/finance","/reports"];
export const featureForPage=(path:string)=>proPages.some(p=>path===p||path.startsWith(p+"/"))?"pro":(path==="/offline-workspace.html"||path==="/assistant")?"enterprise":"core";

// The server decides access. A stored plan or period alone is not a paid entitlement.
export function accessSummary(b:BillingStatus){
 if(b.internal_testing) return {label:"Owner testing",dateLabel:"Access ends",date:null,paid:false,trial:false};
 if(b.status==="trialing")return {label:b.active?"Pilot trial":"Pilot ended",dateLabel:b.active?"Pilot ends":"Pilot ended",date:b.trial_ends_at,paid:false,trial:b.active};
 if(b.status==="trial"||b.plan==="trial"){
   const trial=b.active&&b.plan==="trial";
   return {label:trial?"7-day free trial":"Trial ended",dateLabel:trial?"Trial ends":"Trial ended",date:b.trial_ends_at,paid:false,trial};
 }
 const plan=billingPlans.find(p=>p.id===b.plan&&p.id===b.paid_plan);
 if(b.active&&plan)return {label:plan.name,dateLabel:"Paid access ends",date:b.period_end,paid:true,trial:false};
 const expired=!b.active&&!!b.period_end&&billingPlans.some(p=>p.id===b.paid_plan)&&
   ["active","past_due","cancelled"].includes(b.status)&&Date.parse(b.period_end)<=Date.now();
 return {label:b.active?"Checking subscription":"No active subscription",dateLabel:expired?"Paid access ended":"Payment status",date:expired?b.period_end:null,paid:false,trial:false};
}
