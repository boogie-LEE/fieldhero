export function safeCompanyLogo(value:unknown):string|undefined{return typeof value==="string"&&value.length<=180000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:undefined}
