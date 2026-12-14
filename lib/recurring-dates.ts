export type RepeatCadence = "daily" | "weekly" | "monthly";
// Civil dates, independent of device timezone. Monthly dates retain the original day when possible.
export function recurringDates(start:string,cadence:RepeatCadence,count:number):string[] {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!Number.isInteger(count)||count<2||count>12||!["daily","weekly","monthly"].includes(cadence))throw new Error("Choose a valid date and 2–12 jobs.");
 const first=new Date(start+"T00:00:00Z");if(!Number.isFinite(first.getTime())||first.toISOString().slice(0,10)!==start||first.getUTCFullYear()<2000||first.getUTCFullYear()>2098)throw new Error("Choose a valid start date.");
 return Array.from({length:count},(_,i)=>{
  const d=new Date(first);
  if(cadence==="monthly"){d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+i);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(last,first.getUTCDate()));}
  else d.setUTCDate(d.getUTCDate()+i*(cadence==="weekly"?7:1));
  return d.toISOString().slice(0,10);
 });
}
