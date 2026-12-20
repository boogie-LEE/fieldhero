// node --experimental-strip-types tests/record-amounts.mjs
import assert from "node:assert/strict";
import {lineSubtotal,plusTax,taxOn,validAmount} from "../lib/record-amounts.ts";
assert.equal(lineSubtotal([{qty:1.5,rate:99.99}]),149.99);
assert.equal(lineSubtotal([{qty:0.5,rate:0.01},{qty:0.5,rate:0.01}]),0.01);
assert.equal(plusTax(0.1,0.2),0.3);
assert.equal(taxOn(0.1,15),0.02);
assert.equal(taxOn(199.99,0),0);
assert.equal(taxOn(100,12.5),12.5);
assert.equal(validAmount(1.001),false);
for (const bad of [-1,NaN,Infinity,1e25,1e-10]) {
 assert.ok(Number.isNaN(lineSubtotal([{qty:1,rate:bad}])));
}
for(let cents=0;cents<=10000;cents++) {
 const expected=Math.floor((cents*15+50)/100)/100;
 assert.equal(taxOn(cents/100,15),expected);
 assert.equal(lineSubtotal([{qty:cents/100,rate:0.15}]),expected);
 assert.equal(plusTax(cents/100,expected),(cents+Math.round(expected*100))/100);
}
console.log("Passed decimal, invalid amount and 10,001 subtotal cases");
