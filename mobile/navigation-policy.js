// Store builds must use the restricted, consumption-only origin. No URL/user-agent override.
export const storeBuild=process.env.EXPO_PUBLIC_FIELDHERO_STORE_BUILD==="1";
export function resolveMobileOrigin(){return storeBuild?"https://fieldhero-play.vercel.app":"https://fieldhero-drab.vercel.app";}
export function allowMobileNavigation(value,origin){try{const u=new URL(value);if(u.protocol!=="https:"||u.origin!==origin||u.username||u.password)return false;return true}catch{return false}}
