// Version of the checkout disclosure, not a final legal agreement.
export const RECURRING_CONSENT_VERSION="2026-12-11-draft";
/** @param {unknown} value */
export function hasRecurringConsent(value){return value!==null&&typeof value==="object"&&Object.hasOwn(value,"recurringConsent")&&Object.hasOwn(value,"consentVersion")&&value.recurringConsent===true&&value.consentVersion===RECURRING_CONSENT_VERSION}
