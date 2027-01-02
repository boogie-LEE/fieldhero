// Dates are calendar dates in South Africa, not browser UTC-day conversions.
export function todaySast(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Johannesburg",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);return ["year","month","day"].map(k=>parts.find(p=>p.type===k)?.value).join("-");
}
function epoch(date:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 const t=Date.parse(date+"T00:00:00Z");
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===date?t:null;
}
export function daysBetween(start:string,end:string){
 const a=epoch(start),b=epoch(end);return a===null||b===null?null:(b-a)/86400000;
}
export function alternativeEnd(originalStart:string,originalEnd:string,newStart:string){
 const len=daysBetween(originalStart,originalEnd),from=epoch(newStart);
 return len===null||len<0||len>365||from===null?"":new Date(from+len*86400000).toISOString().slice(0,10);
}
export function monthCells(month:string){
 const first=epoch(month+"-01");if(first===null)return [];
 const date=new Date(first),offset=(date.getUTCDay()+6)%7;
 const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
 return [...Array<string|null>(offset).fill(null),...Array.from({length:last},(_,i)=>month+"-"+String(i+1).padStart(2,"0"))];
}
export function leaveReviewer(role:string){return role==="owner"||role==="manager"}
export function requestDateIssue(start:string,end:string){
 const length=daysBetween(start,end);return length===null||length<0||length>365?"Choose a valid start and end date (up to 366 calendar days).":"";
}

type AwayRecord={status:string;start_date:string;end_date:string};
// Use a difference array across the visible month, rather than scanning all requests
// twice for every day on each mobile keystroke. Dates are ISO calendar dates.
export function approvedAwayCounts(cells:readonly (string|null)[],rows:readonly AwayRecord[]):Record<string,number>{
 const days=cells.filter((d):d is string=>d!==null),counts:Record<string,number>={};
 if(!days.length)return counts;
 const diff=Array<number>(days.length+1).fill(0);
 function boundary(value:string,inclusive:boolean){let low=0,high=days.length;while(low<high){const mid=(low+high)>>>1;if(days[mid]<value||(inclusive&&days[mid]===value))low=mid+1;else high=mid}return low}
 for(const row of rows){if(row.status!=="approved"||row.start_date>row.end_date||row.end_date<days[0]||row.start_date>days[days.length-1])continue;
  const start=boundary(row.start_date,false),end=boundary(row.end_date,true);if(start<end){diff[start]++;diff[end]--}
 }
 let total=0;for(let i=0;i<days.length;i++){total+=diff[i];counts[days[i]]=total}
 return counts;
}
