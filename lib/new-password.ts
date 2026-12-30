// Local checks for newly chosen passwords only. Never send, log or persist candidates.
// This does not query a breach directory or change Supabase Auth's server policy.
export function predictablePassword(value:string, email?:string):boolean {
  const text=value.normalize("NFKC").trim().toLowerCase();
  if(!text)return true;
  if(email && text===email.trim().toLowerCase())return true;
  const compact=text.replace(/[\s._@!#?$%+-]/g,"");
  if(!compact || /^(?:password|passw[o0]rd|qwerty|fieldhero|veylon|letmein|welcome)\d*$/.test(compact))return true;
  // Short repeated patterns, including ones repeated with inconsistent case.
  for(let i=1;i<=Math.min(6,Math.floor(compact.length/2));i++){
    if(compact.length%i===0 && compact.slice(0,i).repeat(compact.length/i)===compact)return true;
  }
  return false;
}
