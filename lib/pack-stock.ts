// Mirrors the pilot ledger's sealed/loose rules for a preview. The DB remains authoritative.
export type PackBalance={sealed:number;loose:number;size:number;value?:number};
const LIM=1000000000;
export function wholeStockCount(input:string|number):number|null{
 const v=String(input).trim();
 if(!/^\d+$/.test(v))return null;
 const n=Number(v);
 return Number.isSafeInteger(n)&&n>=0&&n<=LIM?n:null;
}
export function packPreview(item:PackBalance,kind:string,packsRaw:string|number,singlesRaw:string|number){
 const packs=wholeStockCount(packsRaw),singles=wholeStockCount(singlesRaw),size=wholeStockCount(item.size);
 const oldSealed=wholeStockCount(item.sealed),oldLoose=wholeStockCount(item.loose);
 if(packs===null||singles===null||size===null||!size||oldSealed===null||oldLoose===null)return {ok:false as const,message:"Enter whole, non-negative stock counts."};
 const before=oldSealed*size+oldLoose,units=packs*size+singles;
 if(!Number.isSafeInteger(units)||units>LIM||before>LIM||(!units&&kind!=="count"))return {ok:false as const,message:"Enter a valid number of units."};
 let sealed=oldSealed,loose=oldLoose,opened=0;
 if(kind==="count"){sealed=packs;loose=singles;}
 else if(kind==="buy"){sealed+=packs;loose+=singles;}
 else if(kind==="open"){
  if(singles!==0||packs>sealed)return {ok:false as const,message:"Select available sealed packs to open."};
  sealed-=packs;loose+=packs*size;opened=packs;
 }else if(["sale","withdraw","waste","transfer"].includes(kind)){
  if(packs>sealed||units>before)return {ok:false as const,message:"Insufficient sealed packs or available units."};
  opened=Math.max(0,Math.ceil((singles-loose)/size));
  sealed-=packs+opened;loose+=opened*size-singles;
 }else return {ok:false as const,message:"Choose a stock movement."};
 const remaining=sealed*size+loose;
 if(sealed<0||loose<0||remaining>LIM)return {ok:false as const,message:"Stock balance exceeds the supported quantity."};
 const change=remaining-before;
 // Existing weighted carrying value is in cents; purchases/empty opening counts use the entered receipt cost instead.
 let costChange:number|null=null;
 if(typeof item.value==="number"&&Number.isSafeInteger(item.value)&&item.value>=0&&before>0&&kind!=="buy"){
  const magnitude=BigInt(Math.abs(change))*BigInt(item.value),base=BigInt(before);
  const rounded=Number((magnitude+base/2n)/base);
  if(Number.isSafeInteger(rounded))costChange=change<0?-rounded:rounded;
 }
 return {ok:true as const,sealed,loose,remaining,change,opened,costChange};
}
export function packedCount(amount:number,size:number){
 const n=Math.abs(amount);
 return {negative:amount<0,packs:Math.floor(n/size),loose:n%size};
}

export function shiftPreview(start:string,end:string,employee:string,rows:{emp?:string;kind:string;request:{start:string;end:string}}[],rate?:number){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(end))return {ok:false as const,message:"Choose a start and end in SAST."};
 const a=Date.parse(start+":00+02:00"),b=Date.parse(end+":00+02:00"),minutes=(b-a)/60000;
 if(!Number.isFinite(minutes)||new Date(a+7200000).toISOString().slice(0,16)!==start||new Date(b+7200000).toISOString().slice(0,16)!==end||minutes<=0||minutes>1440)return {ok:false as const,message:"A shift must be longer than zero and no more than 24 hours."};
 if(rows.some(e=>e.kind==="shift"&&e.emp===employee&&Date.parse(e.request.start)<b&&Date.parse(e.request.end)>a))return {ok:false as const,message:"This employee already has an overlapping shift."};
 const rateCents=typeof rate==="number"&&Number.isFinite(rate)&&rate>=0?Math.round(rate*100):null;
 const wage=rateCents===null||!Number.isSafeInteger(rateCents)?null:Number((BigInt(rateCents)*BigInt(minutes)+30n)/60n);
 return {ok:true as const,minutes,wage};
}
