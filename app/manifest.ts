import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
 return {name:"FieldHero",short_name:"FieldHero",description:"Business and field service management",start_url:"/",scope:"/",display:"standalone",background_color:"#f8fafc",theme_color:"#2563eb",icons:[{src:"/fieldhero-icon.svg",sizes:"any",type:"image/svg+xml",purpose:"any"}]};
}
