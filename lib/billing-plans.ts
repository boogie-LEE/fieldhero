export const billingPlans = [
 {id:"starter",name:"Starter",monthlyCents:19900,employeeLimit:3},
 {id:"pro",name:"Pro",monthlyCents:49900,employeeLimit:15},
 {id:"enterprise",name:"Enterprise",monthlyCents:99900,employeeLimit:null},
] as const;
export type BillingPlanId = typeof billingPlans[number]["id"];
