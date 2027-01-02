// Inventory quantities have three decimal places; costs are stored in integer cents.
const Q=1000n, MAX=99999999999999n, MAX_DELTA=100000000000n;
function fixed(raw:string|number,places:number,signed=false):bigint|null{
 const value=String(raw).trim();
 const match=new RegExp("^"+(signed?"([+-]?)":"()")+"(\\d{1,14})(?:\\.(\\d{1,"+places+"}))?$").exec(value);
 if(!match)return null;
 const units=BigInt(match[2]+(match[3]||"").padEnd(places,"0"));
 if(units>MAX)return null;
 return match[1]==="-"?-units:units;
}
export function inventoryNumber(value:string|number,places:2|3):number|null{
 const units=fixed(value,places);
 return units===null?null:Number(units)/10**places;
}
export function stockMovement(quantity:number|string,delta:string,unitCost:number|string,wholeUnit=false){
 const before=fixed(quantity,3),change=fixed(delta,3,true),cost=fixed(unitCost,2);
 if(before===null||cost===null||change===null||change===0n||change>MAX_DELTA||change< -MAX_DELTA)
  return {ok:false as const,message:"Enter a non-zero movement with up to three decimal places."};
 if(wholeUnit&&change%Q!==0n)return {ok:false as const,message:"Use a whole number for this unit."};
 const after=before+change;
 if(after<0n)return {ok:false as const,message:"Insufficient stock at the last loaded balance. Refresh or reduce the withdrawal."};
 if(after>MAX)return {ok:false as const,message:"Stock balance exceeds the supported quantity."};
 const absolute=change<0n?-change:change;
 const cents=(absolute*cost+Q/2n)/Q;
 return {ok:true as const,amount:Number(change)/1000,remaining:Number(after)/1000,estimatedCost:moneyFromCents(cents)};
}
function moneyFromCents(cents:bigint){
 const n=Number(cents),amount=n/100;
 return Number.isSafeInteger(n)&&Math.round(amount*100)===n?amount:null;
}
export function stockValue(items:{quantity:number|string;unit_cost:number|string}[]):number|null{
 let total=0n;
 for(const item of items){
  const quantity=fixed(item.quantity,3),cost=fixed(item.unit_cost,2);
  if(quantity===null||cost===null)return null;
  total+=quantity*cost;
 }
 const cents=(total+Q/2n)/Q;
 return moneyFromCents(cents);
}
// A known, explicit business rejection means the transaction rolled back.
// A timeout, unknown error or operation conflict never permits a new operation ID.
export function rejectedStockMovement(error:{code?:string;message?:string}):boolean{
 return error.code==="P0001"&&["Invalid movement","Insufficient stock","Item unavailable","Restore archived item before recording stock","Check quantity and reason. Stock cannot go below zero.","Use a whole number for this unit.","Invalid job"].includes(error.message||"");
}

// Exact decimal conversion from crates/bags into their contents; no lossy float products.
export function packEquivalent(amount:number|string,pack:number|string):string|null{
 const quantity=fixed(amount,3,true),size=fixed(pack,3);
 if(quantity===null||size===null||size===0n)return null;
 const product=quantity*size,sign=product<0n?"-":"",absolute=product<0n?-product:product;
 const tail=String(absolute%1000000n).padStart(6,"0").replace(/0+$/,'');
 return sign+String(absolute/1000000n)+(tail?"."+tail:"");
}
export function wholeStockUnit(unit:string){return ["crates","birds","bottles","each","cans"].includes(unit)}
