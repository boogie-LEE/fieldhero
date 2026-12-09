export type CustomerImportRow={name:string;email:string;phone:string;address:string};
export function parseCustomerCSV(text:string):CustomerImportRow[]{
 if(text.length>262144)throw Error("Choose a CSV smaller than 256 KB.");
 const source=text.replace(/^\uFEFF/,"");
 const records:string[][]=[];let row:string[]=[],field="",quoted=false,closed=false;
 function cell(){row.push(field.trim());field="";closed=false}
 function record(){cell();if(row.some(Boolean))records.push(row);row=[];if(records.length>201)throw Error("Import at most 200 customers per file.")}
 for(let i=0;i<source.length;i++){
  const c=source[i];
  if(quoted){if(c==='"'){if(source[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue;}
  if(c===","){cell();continue}
  if(c==="\n"||c==="\r"){if(c==="\r"&&source[i+1]==="\n")i++;record();continue}
  if(closed)throw Error("Unexpected text after a quoted field.");
  if(c==='"'){if(field.length)throw Error("Unexpected quotation mark in CSV.");quoted=true;continue;}
  field+=c;
 }
 if(quoted)throw Error("A quoted field is not closed.");
 if(field||row.length||closed)record();
 if(records.length<2)throw Error("Include a header and at least one customer.");
 const headers=records.shift()!.map(x=>x.toLowerCase());
 const allowed=["name","email","phone","address"];
 if(!headers.includes("name")||new Set(headers).size!==headers.length||headers.some(x=>!allowed.includes(x)))throw Error("Use the columns name, email, phone and address. Name is required; other columns are optional.");
 return records.map((values,i)=>{
  if(values.length!==headers.length)throw Error("Column count does not match in customer row "+(i+1)+".");
  const obj=Object.fromEntries(headers.map((h,j)=>[h,values[j]]));
  const r={name:obj.name||"",email:(obj.email||"").toLowerCase(),phone:obj.phone||"",address:obj.address||""};
  if(!r.name||r.name.length>150||r.email.length>254||r.phone.length>50||r.address.length>500||(r.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email))||(r.phone&&r.phone.replace(/[^0-9]/g,"").length<7))throw Error("Invalid customer row "+(i+1)+". Check name, email, phone and field lengths.");
  return r;
 });
}
