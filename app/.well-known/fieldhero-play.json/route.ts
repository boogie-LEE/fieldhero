import {playMode} from "@/lib/play-mode";
export const dynamic="force-static";
export function GET(){return Response.json({application:"FieldHero",package:"za.co.fieldhero.app",consumptionOnly:playMode},{headers:{"Cache-Control":"no-store"}})}
