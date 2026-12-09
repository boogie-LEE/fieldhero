"use client";
import {useEffect,useState} from "react";
export default function ConnectionStatus(){
 const [offline,setOffline]=useState(false);
 useEffect(()=>{const update=()=>setOffline(!navigator.onLine);update();window.addEventListener("online",update);window.addEventListener("offline",update);return()=>{window.removeEventListener("online",update);window.removeEventListener("offline",update)}},[]);
 return offline?<div role="status" className="bg-amber-50 text-amber-900 border border-amber-200 rounded-lg p-3 text-sm">You're offline. New records and changes may not save. Keep this page open and retry when your connection returns.</div>:null;
}
