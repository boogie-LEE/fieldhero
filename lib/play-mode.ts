// Set at build time on a separate, non-commerce origin. Never use query parameters or user-agent detection.
export const playMode=process.env.NEXT_PUBLIC_FIELDHERO_PLAY_MODE==="1";
const blocked=["/","/pricing","/subscriptions","/payments","/download","/install","/industries","/demo","/admin","/api/payments","/offline-workspace.html","/offline.html","/offline-assistant.html"];
export function playBlockedPath(path:string){return blocked.some(p=>p==="/"?path==="/":path===p||path.startsWith(p+"/"))}
