"use client";
import {useState,useRef} from "react";
import {Modal} from "@/components/ui/Modal";
import {useWorkspace} from "@/lib/use-workspace";
import {parseCustomerCSV,type CustomerImportRow} from "@/lib/customer-csv";
export default function CustomerImport({onImported}:{onImported:()=>void}){
 const {db,workspace,manage}=useWorkspace();
 const [open,setOpen]=useState(false),[rows,setRows]=useState<CustomerImportRow[]>([]),[issue,setIssue]=useState(""),[summary,setSummary]=useState(""),[busy,setBusy]=useState(false);
 const generation=useRef(0),running=useRef(false);
 function close(){if(running.current)return;generation.current++;setOpen(false);setRows([]);setIssue("");setSummary("")}
 async function read(file:File|undefined){
  const token=++generation.current;setRows([]);setIssue("");setSummary("");if(!file)return;
  try{if(file.size>262144)throw Error("Choose a CSV smaller than 256 KB.");const value=parseCustomerCSV(await file.text());if(token===generation.current)setRows(value);}
  catch(e){if(token===generation.current)setIssue(e instanceof Error?e.message:"Unable to read CSV")}
 }
 async function save(){
  if(!workspace||!manage||!rows.length||running.current)return;
  running.current=true;setBusy(true);setIssue("");
  try{const r=await db.rpc("import_workspace_customers",{p_business:workspace.id,p_rows:rows});
   if(r.error||!r.data)throw Error(r.error?.message||"Import unavailable.");
   const skipped=Array.isArray(r.data.skipped_rows)?r.data.skipped_rows:[];
   setSummary(String(r.data.inserted)+" customers added. "+skipped.length+" possible duplicates skipped."+(skipped.length?" Skipped customer rows: "+skipped.join(", ")+".":""));
   setRows([]);onImported();
  }catch(e){setIssue((e instanceof Error?e.message:"Import failed.")+" Check the customer list before retrying. Repeated imports skip matching contacts.")}
  finally{running.current=false;setBusy(false)}
 }
 if(!manage)return null;
 return <><button className="btn-secondary" onClick={()=>setOpen(true)}>Import CSV</button><Modal open={open} onClose={close} title="Import customers" footer={<><button className="btn-secondary" disabled={busy} onClick={close}>Close</button><button className="btn-primary" disabled={busy||!rows.length} onClick={save}>{busy?"Importing…":"Confirm import ("+rows.length+")"}</button></>}>
 <div className="space-y-3"><p className="text-sm">Import up to 200 customers per file. Use only customer records your business is authorised to process. Existing records are not overwritten. Imported customers are not automatically opted into WhatsApp.</p><a className="text-blue-600 underline text-sm" href="/customer-import-template.csv" download>Download CSV template</a><label className="label">Customer CSV file<input type="file" accept=".csv,text/csv" className="input mt-1" disabled={busy} onChange={e=>void read(e.target.files?.[0])}/></label>
 {issue&&<p role="alert" className="text-red-600 text-sm">{issue}</p>}{summary&&<p role="status" className="text-sm font-medium">{summary}</p>}
 {rows.length>0&&<><p className="text-sm">Review {rows.length} rows before importing. Matching email or normalized phone (or name for rows without contact details) will be skipped. Similar names with different contact details may still be separate records.</p><div className="max-h-60 overflow-auto border rounded-lg divide-y">{rows.map((r,i)=><div className="p-2 text-sm break-words" key={i}><strong>{i+1}. {r.name}</strong><div className="text-slate-500">{[r.email,r.phone,r.address].filter(Boolean).join(" · ")}</div></div>)}</div></>}
 </div></Modal></>
}
