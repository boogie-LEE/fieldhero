import type {PDFPage} from "pdf-lib";
export async function buildAssistantPDF(title:string,body:string,brand="FieldHero"){
 const {PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);const blue=rgb(.08,.25,.55),ink=rgb(.12,.17,.25);
 const clean=(v:string)=>v.replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,"-").replace(/[^\x20-\x7e\xa0-\xff\n]/g,"?");
 let page:PDFPage,y=0;function next(){page=pdf.addPage([595,842]);page.drawRectangle({x:0,y:790,width:595,height:52,color:blue});const heading=clean(brand).replace(/\n/g," ").slice(0,68);let fitted=heading;while(bold.widthOfTextAtSize(fitted,13)>510)fitted=fitted.slice(0,-1);page.drawText(fitted,{x:40,y:812,size:13,font:bold,color:rgb(1,1,1)});page.drawText("FIELDHERO  /  DRAFT FOR REVIEW",{x:40,y:797,size:8,font,color:rgb(1,1,1)});y=760;}next();
 for(const [i,line] of (clean(title)+"\n\n"+clean(body)).split("\n").entries()){const f=i===0||/^#{1,4}\s/.test(line)?bold:font;const size=i===0?15:10;const content=line.replace(/^#{1,4}\s/,"").replace(/\*\*/g,"");let row="";const draw=()=>{if(y<58)next();page.drawText(row,{x:42,y,size,font:f,color:ink});y-=size+5;row="";};
 for(const c of content){if(row&&f.widthOfTextAtSize(row+c,size)>510)draw();row+=c;}draw();}
 const pages=pdf.getPages();pages.forEach((p,i)=>p.drawText("Draft - review before use  |  "+(i+1)+"/"+pages.length,{x:42,y:30,size:9,font,color:blue}));return pdf.save();
}
export async function downloadAssistantPDF(title:string,body:string,brand="FieldHero"){const bytes=await buildAssistantPDF(title,body,brand),url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/pdf"}));const a=document.createElement("a");a.href=url;a.download=(title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"fieldhero-draft")+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
