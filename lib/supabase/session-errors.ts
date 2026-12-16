// Missing/expired sessions are an expected signed-out state, not an outage.
// Unknown errors fail closed, without trusting any returned user.
export function classifySessionError(error: {name?:string;status?:number;code?:string}|null|undefined):"ok"|"signed-out"|"unavailable" {
 if(!error)return "ok";
 if(error.name==="AuthSessionMissingError")return "signed-out";
 if(error.name==="AuthRetryableFetchError"||error.status===429||error.status===0||(error.status!==undefined&&error.status>=500))return "unavailable";
 if(["session_not_found","session_expired","refresh_token_not_found","refresh_token_already_used","bad_jwt","user_not_found"].includes(error.code||"")||[401,403].includes(error.status||0))return "signed-out";
 return "unavailable";
}
