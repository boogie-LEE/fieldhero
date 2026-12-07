export const billingPlans = [
 {id:"starter",name:"Starter",monthlyCents:19900,employeeLimit:5,features:["Up to 5 employees","Customers, jobs and basic scheduling","Quotations, invoices and printable PDFs","Company announcements and in-app reminders","Account security and team access","Job checklists and inspections","Business branding and support centre"]},
 {id:"pro",name:"Pro",monthlyCents:49900,employeeLimit:15,features:["Everything in Starter","Up to 15 employees","Inventory and stock movements","Employee timesheets and approvals","Advanced weekly scheduling","Financial reports and business analytics","Customer portal and quote signatures","GPS attendance, company messaging and leave","QR and barcode lookup"]},
 {id:"enterprise",name:"Enterprise",monthlyCents:99900,employeeLimit:null,features:["Everything in Pro","No plan-imposed employee limit","Encrypted offline workspace and draft synchronization","Company device push notifications","Gemini generation (administrator-only fictional testing)","Private business assistant, quotation calculator, scheduling checks and saved drafts"]},
] as const;
export type BillingPlanId = typeof billingPlans[number]["id"];
export type BillingStatus={status:string;plan:BillingPlanId|"trial"|null;paid_plan:string|null;trial_ends_at:string|null;period_end:string|null;active:boolean;employee_limit:number|null;staff_count:number;pro:boolean;enterprise:boolean};
export const proPages=["/messages","/leave","/scanner","/schedule","/analytics","/inventory","/timesheets","/live-gps","/portal-management","/signatures","/finance","/reports"];
export const featureForPage=(path:string)=>proPages.some(p=>path===p||path.startsWith(p+"/"))?"pro":(path==="/offline-workspace.html"||path==="/assistant")?"enterprise":"core";
