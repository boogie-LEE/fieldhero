import QRCode from "qrcode";
import {androidRelease} from "@/lib/android-release";
export const dynamic="force-static";
export async function GET(){const png=await QRCode.toBuffer(androidRelease.downloadPage,{type:"png",errorCorrectionLevel:"M",width:320,margin:4,color:{dark:"#0f172a",light:"#ffffff"}});return new Response(new Uint8Array(png),{headers:{"Content-Type":"image/png","Cache-Control":"public, max-age=86400"}})}
