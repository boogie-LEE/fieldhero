// Use scaled decimal arithmetic so rounding is independent of floating point products.
const scale = BigInt(100000000);
function decimal(value: number) {
  if (!Number.isFinite(value) || value < 0) return null;
  const [whole, fraction = ""] = (value > 0 && value < 1e-6 ? value.toFixed(8) : String(value)).split(".");
  if (!/^\d+$/.test(whole) || fraction.length > 8 || Number(whole+"."+fraction)!==value) return null;
  return BigInt(whole + fraction.padEnd(8, "0"));
}
function toAmount(units: bigint, divisor: bigint) {
  const cents = Number((units + divisor / BigInt(2)) / divisor);
  return Number.isSafeInteger(cents) && Math.round(cents / 100 * 100) === cents ? cents / 100 : NaN;
}
export function validAmount(value: number) {
  const cents = Math.round(value * 100);
  return value >= 0 && Number.isSafeInteger(cents) && cents / 100 === value;
}
function documentDecimal(value:number|string){
 if(typeof value==="string"&&!/^\d+(?:\.\d{1,8})?$/.test(value.trim()))return null;
 return decimal(Number(value));
}
export function lineSubtotal(items: {qty: number|string; rate: number|string}[]) {
  let sum = BigInt(0);
  for (const item of items) {
    const qty = documentDecimal(item.qty), rate = documentDecimal(item.rate);
    if (qty === null || rate === null) return NaN;
    sum += qty * rate;
  }
  return toAmount(sum, scale * scale / BigInt(100));
}
export function taxOn(subtotal: number, percent: number) {
  const rate = decimal(percent);
  if (rate === null || !validAmount(subtotal)) return NaN;
  return toAmount(BigInt(Math.round(subtotal * 100)) * rate, scale * BigInt(100));
}
export function plusTax(subtotal: number, tax: number) {
  if (!validAmount(subtotal) || !validAmount(tax)) return NaN;
  return toAmount(BigInt(Math.round(subtotal * 100)) + BigInt(Math.round(tax * 100)), BigInt(1));
}

// Round the aggregate only once for accounting. Explain any difference between
// that subtotal and the individual amounts shown at two decimal places.
export function documentAmounts(items: {qty: number|string; rate: number|string}[], subtotal: number) {
  const amounts = items.map(item => {
    const value = lineSubtotal([item]);
    // Preserve rendering for legacy records outside the current input limits.
    return Number.isFinite(value) ? value : Number(item.qty) * Number(item.rate);
  });
  const cents = amounts.reduce((sum, value) => sum + Math.round(value * 100), 0);
  const adjustment = Number.isSafeInteger(cents) && lineSubtotal(items) === Number(subtotal)
    ? (Math.round(Number(subtotal) * 100) - cents) / 100 : 0;
  return {amounts, adjustment};
}
