"use client";
import {useEffect,useRef,useId} from "react";
import {createPortal} from "react-dom";
import {X} from "lucide-react";
export function Modal({open,onClose,title,children,footer}:{open:boolean;onClose:()=>void;title:string;children:React.ReactNode;footer?:React.ReactNode}){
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
  const resize=()=>{
   if(layer.current){layer.current.style.top=(viewport?.offsetTop||0)+"px";layer.current.style.height=(viewport?.height||window.innerHeight)+"px";}
  };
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
  return()=>{document.body.style.overflow=overflow;viewport?.removeEventListener("resize",resize);viewport?.removeEventListener("scroll",resize);window.removeEventListener("resize",resize);document.removeEventListener("keydown",key);previous?.focus({preventScroll:true});};
 },[open]);
 if(!open||typeof document==="undefined")return null;
 return createPortal(<div ref={layer} className="fh-modal-layer"><div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose}/><div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className="fh-modal-panel bg-white shadow-xl"><header className="shrink-0 flex items-center justify-between border-b border-slate-100 px-4 py-3"><h3 id={titleId} className="font-semibold text-slate-900">{title}</h3><button type="button" onClick={onClose} className="min-h-11 min-w-11 grid place-items-center rounded-lg" aria-label="Close"><X className="h-5 w-5"/></button></header><div className="fh-modal-body">{children}</div>{footer&&<footer className="shrink-0 border-t border-slate-100 px-4 py-3 flex gap-2 justify-end flex-wrap">{footer}</footer>}</div></div>,document.body);
}
