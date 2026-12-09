"use client";
import {createContext,useContext,useEffect,useRef} from "react";
const Drafts=createContext<Map<string,unknown>|null>(null);
// Mounted inside the identity-keyed shell. Nothing is written to localStorage,
// the service worker, a database, or a different account/workspace.
export function RecordDraftProvider({children}:{children:React.ReactNode}){
 const drafts=useRef(new Map<string,unknown>());
 return <Drafts.Provider value={drafts.current}>{children}</Drafts.Provider>;
}
export function useRecordDraft<T>(kind:string,open:boolean,form:T){
 const store=useContext(Drafts);
 useEffect(()=>{if(open&&store)store.set(kind,structuredClone(form))},[store,kind,open,form]);
 return {restore:(initial:T):T=>store?.has(kind)?structuredClone(store.get(kind) as T):initial,clear:()=>store?.delete(kind)};
}
