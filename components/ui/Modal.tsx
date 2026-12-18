"use client";
import {useEffect,useRef,useId} from "react";
import {createPortal} from "react-dom";
import {X} from "lucide-react";
export function Modal({open,onClose,title,children,footer,error}:{open:boolean;onClose:()=>void;title:string;children:React.ReactNode;error?:string;footer?:React.ReactNode}){
 const alert=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(open&&error)alert.current?.focus()},[open,error]);
 const layer=useRef<HTMLDivElement>(null);
 const panel=useRef<HTMLDivElement>(null);
 const titleId=useId();
 const close=useRef(onClose);close.current=onClose;
 useEffect(()=>{
  if(!open)return;
  const previous=document.activeElement as HTMLElement|null;
  const overflow=document.body.style.overflow;
  document.body.style.overflow="hidden";
  const viewport=window.visualViewport;
  let frame=0;
  const revealField=()=>{
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{
    const dialog=panel.current,field=document.activeElement;
    if(!dialog||!(field instanceof HTMLElement)||!dialog.contains(field)||!field.closest(".fh-modal-body"))return;
    const body=dialog.querySelector<HTMLElement>(".fh-modal-body")!;
    const scroller=getComputedStyle(body).overflowY==="visible"?dialog:body;
    const box=scroller.getBoundingClientRect(),input=field.getBoundingClientRect();
    const footer=dialog.querySelector("footer");
    const bottom=footer?Math.min(box.bottom,footer.getBoundingClientRect().top):box.bottom;
    if(input.top<box.top+6||input.bottom>bottom-6){
     scroller.scrollTop+=input.top-box.top-Math.max(6,(bottom-box.top-input.height)/2);
    }
   });
  };
  const resize=()=>{
   if(layer.current){layer.current.style.top=(viewport?.offsetTop||0)+"px";layer.current.style.height=(viewport?.height||window.innerHeight)+"px";}
   revealField();
  };
  document.addEventListener("focusin",revealField);
  resize();viewport?.addEventListener("resize",resize);viewport?.addEventListener("scroll",resize);window.addEventListener("resize",resize);
  panel.current?.focus({preventScroll:true});
  const key=(e:KeyboardEvent)=>{
   if(e.key==="Escape"){e.preventDefault();close.current();}
   if(e.key==="Tab"){
    const nodes=Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]')||[]).filter(n=>n.getClientRects().length>0);
    if(!nodes.length){e.preventDefault();return;}
    const first=nodes[0],last=nodes[nodes.length-1];
    if(e.shiftKey&&(document.activeElement===first||document.activeElement===panel.current)){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
   }
  };
  document.addEventListener("keydown",key);
  return()=>{cancelAnimationFrame(frame);document.removeEventListener("focusin",revealField);document.body.style.overflow=overflow;viewport?.removeEventListener("resize",resize);viewport?.removeEventListener("scroll",resize);window.removeEventListener("resize",resize);document.removeEventListener("keydown",key);previous?.focus({preventScroll:true});};
 },[open]);
 if(!open||typeof document==="undefined")return null;
 return createPortal(<div ref={layer} className="fh-modal-layer"><div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}/><div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className="fh-modal-panel bg-white shadow-xl"><header className="shrink-0 flex items-center justify-between border-b border-slate-100 px-4 py-3"><h3 id={titleId} className="font-semibold text-slate-900">{title}</h3><button type="button" onClick={onClose} className="min-h-11 min-w-11 grid place-items-center rounded-lg" aria-label="Close"><X className="h-5 w-5"/></button></header><div className="fh-modal-body">{error&&<div ref={alert} role="alert" tabIndex={-1} className="mb-3 rounded-lg bg-red-50 text-red-900 p-2 text-sm break-words">{error}</div>}{children}</div>{footer&&<footer className="shrink-0 border-t border-slate-100 px-4 py-3 flex gap-2 justify-end flex-wrap">{footer}</footer>}</div></div>,document.body);
}
