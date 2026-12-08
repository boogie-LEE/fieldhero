"use client";
import {useEffect,useState} from "react";
import {playMode} from "@/lib/play-mode";
type InstallEvent=Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
export default function InstallApp(){const [prompt,setPrompt]=useState<InstallEvent|null>(null);useEffect(()=>{if(playMode)return;if("serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});const listener=(e:Event)=>{e.preventDefault();setPrompt(e as InstallEvent)};window.addEventListener("beforeinstallprompt",listener);return()=>window.removeEventListener("beforeinstallprompt",listener)},[]);return prompt?<button className="fh-install-prompt btn-primary fixed bottom-6 right-4 z-30 shadow-lg" onClick={async()=>{await prompt.prompt();await prompt.userChoice;setPrompt(null)}}>Install FieldHero</button>:null;}
