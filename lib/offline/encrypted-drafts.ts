// Explicit opt-in drafts only. Never store auth tokens or payment credentials here.
export type DraftScope={userId:string;businessId:string};
const prefix="fh-draft-v1:";
const encoder=new TextEncoder();
const decoder=new TextDecoder();
function keyName(scope:DraftScope,id:string){return prefix+encodeURIComponent(scope.userId)+":"+encodeURIComponent(scope.businessId)+":"+encodeURIComponent(id);}
function encode(bytes:Uint8Array){return btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(""));}
function decode(s:string){return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
async function derive(passphrase:string,salt:Uint8Array<ArrayBuffer>){
 if(passphrase.length<12)throw new Error("Use a separate offline passphrase of at least 12 characters.");
 const material=await crypto.subtle.importKey("raw",encoder.encode(passphrase),"PBKDF2",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export async function saveDraft(scope:DraftScope,id:string,value:unknown,passphrase:string){
 const name=keyName(scope,id);
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await derive(passphrase,salt);
 const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(name)},key,encoder.encode(JSON.stringify(value)));
 localStorage.setItem(name,JSON.stringify({salt:encode(salt),iv:encode(iv),ciphertext:encode(new Uint8Array(ciphertext))}));
}
export async function readDraft(scope:DraftScope,id:string,passphrase:string):Promise<unknown>{
 const name=keyName(scope,id),raw=localStorage.getItem(name);
 if(!raw)return null;
 const record=JSON.parse(raw);
 const key=await derive(passphrase,decode(record.salt));
 const plaintext=await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(record.iv),additionalData:encoder.encode(name)},key,decode(record.ciphertext));
 return JSON.parse(decoder.decode(plaintext));
}
export function removeDraft(scope:DraftScope,id:string){localStorage.removeItem(keyName(scope,id));}
