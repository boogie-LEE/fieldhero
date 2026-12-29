"use client";
import {useSyncExternalStore} from "react";
import copy from "../../public/pilot-copy.json";

type Language="en"|"af"|"zu";
const key="fh-desk-language";
function language():Language {
 try{const l=localStorage.getItem(key);return l==="af"||l==="zu"?l:"en"}catch{return "en"}
}
function subscribe(update:()=>void){
 window.addEventListener("storage",update);
 window.addEventListener("pilot-language",update);
 return ()=>{window.removeEventListener("storage",update);window.removeEventListener("pilot-language",update)};
}
const base=()=>"en" as const;
export function useLanguage(){return useSyncExternalStore(subscribe,language,base)}
export function translate(lang:Language,value:string){
 const text=value.trim();
 if(lang==="en"||!Object.prototype.hasOwnProperty.call(copy,text))return value;
 return value.replace(text,copy[text as keyof typeof copy][lang==="af"?0:1]);
}
export function useCopy(){
 const lang=useLanguage();
 return (value:string)=>translate(lang,value);
}
export function LanguagePicker(){
 const lang=useLanguage();
 return <select className="input" aria-label={translate(lang,"Language")} style={{width:"auto",maxWidth:"100%"}} value={lang} onChange={e=>{
  try{localStorage.setItem(key,e.target.value);window.dispatchEvent(new Event("pilot-language"))}catch{}
 }}><option value="en">English</option><option value="af">Afrikaans</option><option value="zu">isiZulu</option></select>
}
