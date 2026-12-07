import type {MetadataRoute} from "next";
export default function sitemap():MetadataRoute.Sitemap{return ["","/pricing","/demo","/privacy","/terms"].map(path=>({url:"https://fieldhero-drab.vercel.app"+(path||"/"),changeFrequency:path===""?"weekly":"monthly",priority:path===""?1:path==="/pricing"?0.8:0.5}));}
