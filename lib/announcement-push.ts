"use client";
import {createClient} from "@/lib/supabase/client";
export function supportsPush(){return typeof window!=="undefined"&&window.isSecureContext&&"Notification" in window&&"serviceWorker" in navigator&&"PushManager" in window}
async function call(body:Record<string,unknown>){const r=await createClient().functions.invoke("announcement-push",{body});if(r.error||r.data?.error)throw Error(r.data?.error||"Notification service could not complete the request.");return r.data}
function keyBytes(value:string){const padded=value+"=".repeat((4-value.length%4)%4);return Uint8Array.from(atob(padded.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))}
export async function enableAnnouncementPush(business:string){
 if(!supportsPush())throw Error("This browser does not support Web Push. On iPhone, open FieldHero from its installed Home Screen icon.");
 if(await Notification.requestPermission()!=="granted")throw Error("Notification permission was not granted.");
 const r=await navigator.serviceWorker.register("/sw.js",{scope:"/"});
 const registration=r.active?r:await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(Error("Service worker is not ready. Refresh and try again.")),10000))]);
 const key=await call({action:"key",business});
 let sub=await registration.pushManager.getSubscription();
 if(sub){const old=sub.options.applicationServerKey;if(old&&Array.from(new Uint8Array(old)).join(",")!==Array.from(keyBytes(key.publicKey)).join(",")){await sub.unsubscribe();sub=null}}
 if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(key.publicKey)});
 try{await call({action:"subscribe",business,subscription:sub.toJSON()})}catch(e){await sub.unsubscribe().catch(()=>false);throw e}
}
export async function disableAnnouncementPush(){
 if(!supportsPush())return;
 const r=await navigator.serviceWorker.getRegistration("/");
 const sub=await r?.pushManager.getSubscription();if(!sub)return;
 // Invalidate the local endpoint even if the server is temporarily offline.
 try{await Promise.race([call({action:"unsubscribe",endpoint:sub.endpoint}),new Promise((_,reject)=>setTimeout(()=>reject(Error("Timeout")),4000))])}catch{}
 if(!await sub.unsubscribe())throw Error("Could not unsubscribe. Check browser notification settings.");
}
export async function sendAnnouncementPush(business:string,announcement:string){return call({action:"dispatch",business,announcement})}
