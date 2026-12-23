import type {PDFPage,PDFFont} from "pdf-lib";
import {documentAmounts, validAmount} from "@/lib/record-amounts";
import {safeCompanyLogo} from "@/lib/company-logo";
type Input={title:string;reference:string;business:string;customer:string;contact?:string;address?:string;logo?:string;dueDate?:string;currency:string;items:{description:string;qty:number;rate:number}[];subtotal:number;tax:number;total:number;paid?:number;notes?:string;bankDetails?:string};
export async function buildDocumentPDF(input:Input){
 const {PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
 const pdf=await PDFDocument.create();const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold),blue=rgb(.08,.25,.55),ink=rgb(.1,.15,.23),muted=rgb(.36,.43,.52);
 const clean=(x:unknown)=>String(x??"").replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,"-").replace(/[^\x20-\x7e\xa0-\xff\n]/g,"?");const money=(v:number)=>input.currency+" "+Number(v||0).toFixed(2);
 let page:PDFPage,y=0;const text=(v:string,x:number,yy:number,size=10,font:PDFFont=normal,color=ink)=>page.drawText(clean(v).replace(/\n/g," "),{x,y:yy,size,font,color});
 function wrap(v:string,width:number,size=10,font=normal){const out:string[]=[];for(const line of clean(v).split("\n")){let row="";for(const char of line){if(font.widthOfTextAtSize(row+char,size)>width&&row){out.push(row);row=""}row+=char}out.push(row)}return out}
 const logo=safeCompanyLogo(input.logo);let image;try{if(logo)image=await pdf.embedJpg(Uint8Array.from(atob(logo.split(",")[1]),c=>c.charCodeAt(0)))}catch{}
 function right(value:string, edge:number, width:number, size:number, font=normal, color=ink) {
   const label=clean(value);
   const natural=font.widthOfTextAtSize(label,size);
   const fitted=natural>width ? size*width/natural : size;
   text(label,edge-font.widthOfTextAtSize(label,fitted),y,fitted,font,color);
 }
 const heading=clean(input.title.toUpperCase()+"  "+input.reference).replace(/\n/g," ");
 const longReference=bold.widthOfTextAtSize(heading,11)>510;
 function next(){page=pdf.addPage([595.28,841.89]);page.drawRectangle({x:0,y:810,width:595.28,height:32,color:blue});text(longReference?input.title.toUpperCase():heading,40,822,11,bold,rgb(1,1,1));y=775;}
 function ensure(h:number){if(y-h<55)next()}
 function block(v:string,size=10,font=normal,color=ink,width=510){for(const line of wrap(v,width,size,font)){ensure(size+5);text(line,42,y,size,font,color);y-=size+5}}
 next();if(image){const scale=Math.min(130/image.width,55/image.height);page!.drawImage(image,{x:42,y:y-image.height*scale,width:image.width*scale,height:image.height*scale});y-=image.height*scale+14;}
 if(longReference)block("Reference: "+input.reference,11,bold,blue);
 block(input.business,20,bold,blue);if(input.contact)block(input.contact,10,normal,muted);if(input.address)block(input.address,10,normal,muted);y-=15;block("Bill to: "+input.customer,12,bold);if(input.dueDate)block("Due / valid until: "+input.dueDate);y-=15;
 const header=()=>{page.drawRectangle({x:40,y:y-7,width:515,height:23,color:rgb(.92,.95,.99)});text("DESCRIPTION",45,y,9,bold,blue);right("QTY",328,67,9,bold,blue);right("RATE",434,98,9,bold,blue);right("AMOUNT",550,108,9,bold,blue);y-=25};ensure(40);header();
 const items=input.items||[];
 const {amounts,adjustment}=documentAmounts(items,input.subtotal);
 for(const [index,item] of items.entries()){
   const lines=wrap(item.description,205,10);
   const rate=Number(item.rate);
   const rateText=Number.isFinite(rate)&&rate>=0&&!validAmount(rate) ? input.currency+" "+rate : money(rate);
   for(let i=0;i<lines.length;i++){
     if(y<75){next();header()}
     text(lines[i],45,y);
     if(i===0){
       right(String(item.qty),328,67,9);
       right(rateText,434,98,9);
       right(money(amounts[index]),550,108,9);
     }
     y-=14;
   }
   page!.drawLine({start:{x:40,y:y+5},end:{x:555,y:y+5},thickness:.5,color:rgb(.85,.89,.94)});
   y-=8;
 }
 ensure(adjustment?146:124);y-=12;
 if(adjustment){text("Rounding",315,y,10,normal,muted);right(money(adjustment),550,160,10,normal,muted);y-=22}
 for(const [label,val] of [["Subtotal",input.subtotal],["Tax",input.tax],["Total",input.total]] as [string,number][]){text(label,315,y,label==="Total"?13:10,bold,blue);right(money(val),550,160,label==="Total"?13:10,bold,blue);y-=22}if(input.paid!==undefined){block("Paid: "+money(input.paid));block("Balance: "+money(Math.max(0,input.total-input.paid)),12,bold)}if(input.notes){y-=8;block("Notes",12,bold);block(input.notes)}if(input.bankDetails){y-=8;block("Payment details",12,bold);block(input.bankDetails);block("Reference: "+input.reference)}
 const pages=pdf.getPages();for(let i=0;i<pages.length;i++){pages[i].drawText("FieldHero | "+(i+1)+" / "+pages.length,{x:42,y:28,size:9,font:normal,color:muted})}
 return pdf.save();
}
export async function downloadDocumentPDF(input:Input){
 const bytes=await buildDocumentPDF(input),url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/pdf"}));const a=document.createElement("a");a.href=url;a.download=(input.title+"-"+input.reference).replace(/[^a-zA-Z0-9_-]/g,"_")+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
