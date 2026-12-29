"use client";
import {useCopy} from "./Language";
import {useState,type InputHTMLAttributes,type ReactNode} from "react";
import type {Choice} from "./model";

export function Field({label,items,...props}:InputHTMLAttributes<HTMLInputElement>&{label:string;items?:string[]}){
 const tr=useCopy();
 const id="list-"+props.name;
 return <label className="min-w-0"><span className="label">{label}</span><input maxLength={100} className="input" {...props} list={items?id:undefined}/>{items&&<datalist id={id}>{items.map(x=><option value={x} key={x}/>)}</datalist>}</label>
}
export function Amount({label,name,required=false,initial=""}:{label:string;name:string;required?:boolean;initial?:string}){
 const tr=useCopy();
 return <Field label={label+" (R)"} name={name} type="number" inputMode="decimal" min="0" max="10000000" step=".01" placeholder="0.00" defaultValue={initial} required={required}/>
}
export function Pick({label,value,choices,change,empty}:{label:string;value:string;choices:Choice[];change:(v:string)=>void;empty?:string}){
 const tr=useCopy();
 return <label className="min-w-0"><span className="label">{label}</span><select className="input" aria-label={label} value={value} onChange={e=>change(e.target.value)}>{empty&&<option value="">{empty}</option>}{choices.map(c=><option key={c.id} value={c.id}>{c.name}{c.date?" · "+c.date:""}</option>)}</select></label>
}
export function Panel({name,children,open=false}:{name:string;children:ReactNode;open?:boolean}){
 const tr=useCopy();
 return <details className="card p-4" open={open}><summary className="font-semibold cursor-pointer">{name}</summary><div className="mt-4 space-y-3">{children}</div></details>
}
export function ReadCode({onRead}:{onRead:(x:string)=>void}){
 const tr=useCopy();
 const [status,setStatus]=useState("");
 return <div><label className="btn-secondary cursor-pointer relative overflow-hidden">{tr("Scan photo")}<input className="absolute inset-0 opacity-0" type="file" accept="image/*" capture="environment" onChange={async e=>{
   const file=e.target.files?.[0];if(!file)return;e.target.value="";
   const url=URL.createObjectURL(file);
   try{setStatus(tr("Reading…"));const {BrowserMultiFormatReader}=await import("@zxing/library");
    const reader=new BrowserMultiFormatReader();const result=await reader.decodeFromImageUrl(url);
    reader.reset();onRead(result.getText());setStatus("");
   }catch{setStatus(tr("Try a clearer photo or enter the code."))}finally{URL.revokeObjectURL(url)}
 }}/></label><span role="status">{status}</span></div>
}
