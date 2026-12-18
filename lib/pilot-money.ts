// Sum decimal products before rounding once to cents, as PostgreSQL numeric does.
function decimal(value:number){
 const [whole,fraction=""]=String(value).split(".");
 if(!/^\d+$/.test(whole)||!/^\d{0,8}$/.test(fraction))return null;
 return BigInt(whole+fraction.padEnd(8,"0"));
}
export function subtotalZar(items:{qty:number|string;rate:number|string}[]){
 let sum=BigInt(0);
 for(const item of items){
  const qty=decimal(Number(item.qty)),rate=decimal(Number(item.rate));
  if(qty===null||rate===null)return NaN;
  sum+=qty*rate;
 }
 const scale=BigInt("100000000000000");
 const cents=Number((sum+scale/BigInt(2))/scale);
 return Number.isSafeInteger(cents)?cents/100:NaN;
}
export function addZar(a:number,b:number){
 return (Math.round(a*100)+Math.round(b*100))/100;
}
