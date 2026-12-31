type Staff={id:string;active?:boolean;working_start?:string|null;working_end?:string|null};
type Scheduled={id?:string;assigned_employee_id?:string|null;scheduled_date?:string|null;scheduled_time?:string|null;estimated_hours?:number|null;status:string;title?:string};
function minute(value?:string|null){
 const m=/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value||"");
 return m?Number(m[1])*60+Number(m[2])+Number(m[3]||0)/60:null;
}
function day(value?:string|null){
 if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const ms=Date.parse(value+"T00:00:00Z");
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value?ms/60000:null;
}
// A local warning only — the transactional server guard checks all jobs, leave and permissions.
export function assignmentIssue(job:Scheduled,staff:Staff|undefined,jobs:Scheduled[]):string{
 if(!job.assigned_employee_id||!job.scheduled_date||!["scheduled","in-progress"].includes(job.status))return "";
 if(!staff||staff.active===false)return "Select an active employee in this workspace.";
 const date=day(job.scheduled_date),start=minute(job.scheduled_time),hours=Number(job.estimated_hours);
 if(date===null||start===null||!Number.isFinite(hours)||hours<=0||hours>24)return "An assigned job needs a valid time and an estimated duration of more than zero, up to 24 hours.";
 const end=start+hours*60,ws=minute(staff.working_start),we=minute(staff.working_end);
 if(end>=1440||(ws!==null&&start<ws)||(we!==null&&end>we))return "This job is outside the employee's working hours.";
 for(const other of jobs){
  if(other.id===job.id||other.assigned_employee_id!==job.assigned_employee_id||["completed","cancelled"].includes(other.status))continue;
  const d=day(other.scheduled_date);
  if(d===null||d<date-1440||d>date)continue;
  const t=minute(other.scheduled_time),h=Number(other.estimated_hours);
  if(t===null||!Number.isFinite(h)||h<=0||h>24)return "An existing assigned job has an unknown time or duration. Check the schedule before assigning more work.";
  if(d+t<date+end&&d+t+h*60>date+start)return "This employee already has an overlapping job.";
 }
 return "";
}
export function scheduleChanged(a:Scheduled,b:Scheduled){
 return ["assigned_employee_id","scheduled_date","estimated_hours"].some(k=>(a[k as keyof Scheduled]??null)!==(b[k as keyof Scheduled]??null))||minute(a.scheduled_time)!==minute(b.scheduled_time)||(!["scheduled","in-progress"].includes(a.status)&&["scheduled","in-progress"].includes(b.status));
}
// Only known server business errors may be displayed; never expose arbitrary database internals.
export function scheduleRejection(message:unknown):string{
 if(typeof message!=="string")return "";
 const known:Record<string,string>={
  "Assign an active employee in this workspace":"Select an active employee in this workspace.",
  "An assigned scheduled job needs a valid time and positive estimated duration":"Assigned jobs need a start time and positive estimated duration.",
  "Job is outside employee working hours":"This job is outside the employee's working hours.",
  "Employee has approved leave":"This employee has approved leave on the selected date.",
  "An existing job has unknown time or duration; correct it before assigning more work":"Correct the existing job's time and duration before assigning more work.",
  "Employee already has an overlapping job":"This employee already has an overlapping job."
 };
 return known[message]||"";
}
