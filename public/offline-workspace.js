(async()=>{
"use strict";
const $=id=>document.getElementById(id),store="fh-offline-workspace-v1",enc=new TextEncoder(),dec=new TextDecoder();
const pref="fh-desk-language", language=$("language");
let lang="en", copy={};
try{lang=localStorage.getItem(pref)||"en"}catch{}
if(!["af","zu"].includes(lang))lang="en";
language.value=lang;
language.onchange=()=>{try{localStorage.setItem(pref,language.value);location.reload()}catch{language.value=lang}};
const stockAPI=typeof OfflineStock==="undefined"?null:OfflineStock;
if(lang!=="en" && stockAPI){
 try{const r=await fetch("/pilot-copy.json",{signal:AbortSignal.timeout(2500)});if(r.ok)copy=await r.json()}catch{}
}
const phrases={
 "Checking connection": [
  "Verbinding word getoets",
  "Kuhlolwa uxhumano"
 ],
 "Offline workspace": [
  "Vanlyn werkruimte",
  "Sebenza ungaxhunyiwe"
 ],
 "Get ready before you leave": [
  "Maak gereed voor jy vertrek",
  "Lungiselela ngaphambi kokuhamba"
 ],
 "Save a copy of your records while you have signal. You can work for up to 8 hours offline.": [
  "Stoor jou rekords terwyl jy sein het. Jy kan tot 8 uur vanlyn werk.",
  "Gcina ikhophi yamarekhodi akho usenoxhumano. Ungasebenza ngaphandle kwe-inthanethi kuze kube amahora angu-8."
 ],
 "Create an offline passphrase": [
  "Skep ’n vanlyn wagfrase",
  "Dala ibinzana eliyimfihlo lokusebenza ungaxhunyiwe"
 ],
 "Show": [
  "Wys",
  "Bonisa"
 ],
 "Use something different from your sign-in password.": [
  "Gebruik iets anders as jou aanmeldwagwoord.",
  "Sebenzisa ibinzana elihlukile kuphasiwedi yakho yokungena."
 ],
 "Prepare this device": [
  "Berei hierdie toestel voor",
  "Lungisa le divayisi"
 ],
 "Unlock saved workspace": [
  "Ontsluit gestoorde werkruimte",
  "Vula indawo elondoloziwe"
 ],
 "Keep your passphrase safe": [
  "Bewaar jou wagfrase veilig",
  "Gcina ibinzana lakho eliyimfihlo liphephile"
 ],
 "Without it, work saved only on this device cannot be recovered. Use a device you trust.": [
  "Daarsonder kan jy werk wat net hier gestoor is, nie herwin nie. Gebruik ’n toestel wat jy vertrou.",
  "Ngaphandle kwalo awukwazi ukubuyisa umsebenzi ogcinwe kule divayisi kuphela. Sebenzisa idivayisi oyethembayo."
 ],
 "How it works": [
  "Hoe dit werk",
  "Indlela okusebenza ngayo"
 ],
 "Before you leave": [
  "Voor jy vertrek",
  "Ngaphambi kokuhamba"
 ],
 "Sign in online. Prepare this device and check that the jobs you need are listed.": [
  "Meld aanlyn aan. Berei die toestel voor en kyk of jou take op die lys is.",
  "Ngena ku-inthanethi. Lungisa le divayisi bese ubheka ukuthi imisebenzi oyidingayo ikhona."
 ],
 "When signal drops": [
  "As die sein wegval",
  "Uma uxhumano lunqamuka"
 ],
 "Open a job, change its status and save. Your team sees it after it syncs.": [
  "Maak ’n taak oop, verander die status en stoor. Jou span sien dit ná sinchronisasie.",
  "Vula umsebenzi, shintsha isimo sawo bese ugcina. Ithimba lakho lizobona ushintsho ngemva kokuvumelanisa."
 ],
 "Back online": [
  "Weer aanlyn",
  "Uma usuxhumekile futhi"
 ],
 "Unlock the workspace and keep it open until no changes are waiting. If sync pauses, review the first item.": [
  "Ontsluit die werkruimte en hou dit oop totdat geen veranderinge wag nie. As dit stop, gaan die eerste item na.",
  "Vula indawo yokusebenza uyishiye ivuliwe kuze kuthunyelwe zonke izinguquko. Uma kuma, hlola into yokuqala."
 ],
 "This page locks when you leave or after 5 minutes of inactivity. Save your form before switching apps.": [
  "Hierdie blad sluit as jy dit verlaat of ná 5 minute sonder aktiwiteit. Stoor voor jy van toepassing wissel.",
  "Leli khasi liyazikhiya uma ulivala noma ngemva kwemizuzu engu-5 ungalisebenzisi. Gcina ifomu ngaphambi kokushintsha uhlelo."
 ],
 "Sync now": [
  "Sinkroniseer nou",
  "Vumelanisa manje"
 ],
 "Lock workspace": [
  "Sluit werkruimte",
  "Khiya indawo"
 ],
 "Waiting to sync": [
  "Wag om te sinkroniseer",
  "Kulinde ukuvumelaniswa"
 ],
 "Jobs": [
  "Werk",
  "Imisebenzi"
 ],
 "Customers": [
  "Klante",
  "Amakhasimende"
 ],
 "Quotes": [
  "Kwotasies",
  "Izilinganiso zamanani"
 ],
 "Invoices": [
  "Fakture",
  "Ama-invoyisi"
 ],
 "New draft": [
  "Nuwe konsep",
  "Okusalungiswa okusha"
 ],
 "Saved records": [
  "Gestoorde rekords",
  "Amarekhodi agciniwe"
 ],
 "Tap a section to see what is on this device.": [
  "Tik op ’n afdeling om gestoorde rekords te sien.",
  "Thepha isigaba ukuze ubone okugciniwe."
 ],
 "Type": [
  "Soort",
  "Uhlobo"
 ],
 "Customer": [
  "Klant",
  "Ikhasimende"
 ],
 "Job": [
  "Werk",
  "Umsebenzi"
 ],
 "Quote": [
  "Kwotasie",
  "Isilinganiso"
 ],
 "Invoice": [
  "Faktuur",
  "I-invoyisi"
 ],
 "Customer name": [
  "Kliënt se naam",
  "Igama lekhasimende"
 ],
 "Amount before tax": [
  "Bedrag voor belasting",
  "Inani ngaphambi kwentela"
 ],
 "Notes": [
  "Notas",
  "Amanothi"
 ],
 "Save on this device": [
  "Stoor op hierdie toestel",
  "Gcina kule divayisi"
 ],
 "Device settings": [
  "Toestelinstellings",
  "Izilungiselelo zedivayisi"
 ],
 "Removing this copy deletes work waiting to sync on this device. Online records stay unchanged.": [
  "As jy dié kopie verwyder, verloor jy werk wat nog wag. Aanlyn rekords bly dieselfde.",
  "Ukususa le khophi kususa umsebenzi osalindile kule divayisi. Amarekhodi aku-inthanethi awashintshi."
 ],
 "Remove saved workspace": [
  "Verwyder gestoorde werkruimte",
  "Susa indawo egciniwe"
 ],
 "Job status": [
  "Taakstatus",
  "Isimo somsebenzi"
 ],
 "Scheduled": [
  "Geskeduleer",
  "Kuhleliwe"
 ],
 "In progress": [
  "Besig",
  "Kuyaqhubeka"
 ],
 "Completed": [
  "Voltooi",
  "Kuqediwe"
 ],
 "Cancelled": [
  "Gekanselleer",
  "Kukhanseliwe"
 ],
 "Cancel": [
  "Kanselleer",
  "Khansela"
 ],
 "Save change": [
  "Stoor verandering",
  "Gcina ushintsho"
 ],
 "Return to FieldHero": [
  "Terug na FieldHero",
  "Buyela ku-FieldHero"
 ],
 "Offline assistant & calculators": [
  "Vanlyn assistent en sakrekenaars",
  "Umsizi nezibali ezingadingi inthanethi"
 ],
 "Offline payments are unavailable.": [
  "Geen vanlyn betalings nie.",
  "Awukwazi ukukhokha ungaxhunyiwe."
 ],
 "At least 12 characters": [
  "Minstens 12 karakters",
  "Okungenani izinhlamvu ezingu-12"
 ],
 "Language": [
  "Taal",
  "Ulimi"
 ],
 "Offline": [
  "Vanlyn",
  "Akuxhunyiwe"
 ],
 "Online": [
  "Aanlyn",
  "Kuxhunyiwe"
 ],
 "No connection": [
  "Geen verbinding",
  "Akukho xhumano"
 ],
 "Connect to the internet and sign in once to prepare this device.": [
  "Koppel aan die internet en meld aan om die toestel voor te berei.",
  "Xhuma ku-inthanethi bese ungena ukuze ulungise le divayisi."
 ],
 "Allow device storage to use offline mode.": [
  "Laat berging op die toestel toe om vanlyn te werk.",
  "Vumela ukugcinwa kwedatha kule divayisi ukuze usebenze ungaxhunyiwe."
 ],
 "Unlock your saved workspace": [
  "Ontsluit jou gestoorde werkruimte",
  "Vula indawo yakho egciniwe"
 ],
 "Use the offline passphrase you created on this device.": [
  "Gebruik die vanlyn wagfrase wat jy hier geskep het.",
  "Sebenzisa ibinzana eliyimfihlo olidalile kule divayisi."
 ],
 "Offline passphrase": [
  "Vanlyn wagfrase",
  "Ibinzana eliyimfihlo langaphandle kwe-inthanethi"
 ],
 "Your sign-in password cannot unlock this copy.": [
  "Jou aanmeldwagwoord kan nie dié kopie ontsluit nie.",
  "Iphasiwedi yokungena ayikwazi ukuvula le khophi."
 ],
 "pending": [
  "hangende",
  "kusalindile"
 ],
 "Workspace locked.": [
  "Werkruimte gesluit.",
  "Indawo ikhiyiwe."
 ],
 "Check your signal and try again.": [
  "Kontroleer jou sein en probeer weer.",
  "Hlola uxhumano bese uzama futhi."
 ],
 "Sign in online and reopen this workspace.": [
  "Meld aanlyn aan en heropen die werkruimte.",
  "Ngena ku-inthanethi uphinde uvule le ndawo yokusebenza."
 ],
 "Offline access expired. Reconnect to refresh. Saved drafts are retained.": [
  "Vanlyn toegang het verstryk. Koppel weer. Jou konsepte is veilig.",
  "Isikhathi sokusebenza ungaxhunyiwe sesiphelile. Phinda uxhume. Okusalungiswa kusagciniwe."
 ],
 "Reconnect and sync to refresh access.": [
  "Koppel weer en sinkroniseer vir toegang.",
  "Phinda uxhume bese uvumelanisa ukuze ungene."
 ],
 "Available until": [
  "Beskikbaar tot",
  "Kutholakala kuze kube"
 ],
 "Syncing…": [
  "Sinkroniseer tans…",
  "Kuyavumelaniswa…"
 ],
 "Retry sync": [
  "Probeer weer sinkroniseer",
  "Phinda uvumelanise"
 ],
 "Draft": [
  "Konsep",
  "Okusalungiswa"
 ],
 "Pending": [
  "Hangend",
  "Okulindile"
 ],
 "No saved changes waiting to sync.": [
  "Geen gestoorde veranderinge wag nie.",
  "Azikho izinguquko ezilindile."
 ],
 "Saved on this device. Keep this page open when you reconnect.": [
  "Op hierdie toestel gestoor. Hou die blad oop wanneer jy weer koppel.",
  "Kugcinwe kule divayisi. Gcina ikhasi livuliwe uma usuxhumekile."
 ],
 "Check this item first. Retry sync instead of creating it again.": [
  "Gaan eers dié item na. Probeer weer sinkroniseer sonder om dit weer te skep.",
  "Hlola lokhu kuqala. Phinda uvumelanise ngaphandle kokukudala futhi."
 ],
 "Last online copy": [
  "Laaste aanlyn kopie",
  "Ikhophi yokugcina eku-inthanethi"
 ],
 "On this device": [
  "Op hierdie toestel",
  "Kule divayisi"
 ],
 "Check with your team before discarding your change.": [
  "Praat met jou span voor jy die verandering weggooi.",
  "Buza ithimba lakho ngaphambi kokususa ushintsho."
 ],
 "Discard this change": [
  "Gooi dié verandering weg",
  "Susa lolu shintsho"
 ],
 "Paid": [
  "Betaal",
  "Okukhokhiwe"
 ],
 "Credit": [
  "Krediet",
  "Ikhredithi"
 ],
 "Due": [
  "Verskuldig",
  "Okukweletwayo"
 ],
 "No records downloaded in this section.": [
  "Geen rekords in dié afdeling afgelaai nie.",
  "Awekho amarekhodi alandiwe kulesi sigaba."
 ],
 "Change job status": [
  "Verander werkstatus",
  "Shintsha isimo somsebenzi"
 ],
 "Edit customer name": [
  "Wysig klantnaam",
  "Hlela igama lekhasimende"
 ],
 "Show more": [
  "Wys meer",
  "Bonisa okwengeziwe"
 ],
 "Offline workspace expired": [
  "Vanlyn toegang het verval",
  "Ukufinyelela kuphelelwe yisikhathi"
 ],
 "Job title": [
  "Taaknaam",
  "Igama lomsebenzi"
 ],
 "Description": [
  "Beskrywing",
  "Incazelo"
 ],
 "Save a customer first.": [
  "Stoor eers ’n kliënt.",
  "Gcina ikhasimende kuqala."
 ],
 "Review and issue online. Tax is calculated when you sync.": [
  "Gaan aanlyn na en reik uit. Belasting word by sinchronisasie bereken.",
  "Hlola bese ukhipha ku-inthanethi. Intela ibalwa uma uvumelanisa."
 ],
 "Your team sees saved changes after sync.": [
  "Jou span sien veranderinge ná sinchronisasie.",
  "Ithimba libona izinguquko ngemva kokuvumelanisa."
 ],
 "Device storage is full. Free up space without clearing FieldHero data.": [
  "Toestelberging is vol. Maak plek sonder om FieldHero se data uit te vee.",
  "Isikhala sesigcwele. Vula isikhala ngaphandle kokusula idatha ye-FieldHero."
 ],
 "Could not unlock. Check your offline passphrase and try again.": [
  "Kon nie ontsluit nie. Gaan jou vanlyn wagfrase na en probeer weer.",
  "Ayivulekile. Hlola ibinzana eliyimfihlo bese uzama futhi."
 ],
 "Please try again.": [
  "Probeer asseblief weer.",
  "Sicela uzame futhi."
 ],
 "Discard this change from this device? This cannot undo a change already saved online.": [
  "Gooi dié verandering weg? Dit sal nie ’n aanlyn verandering ongedaan maak nie.",
  "Ususe lolu shintsho? Lokhu akubuyiseli ushintsho oselugciniwe ku-inthanethi."
 ],
 "Local change discarded.": [
  "Plaaslike verandering verwyder.",
  "Ushintsho lwedivayisi lususiwe."
 ],
 "Sync existing drafts first.": [
  "Sinkroniseer eers bestaande konsepte.",
  "Vumelanisa izinhlaka ezikhona kuqala."
 ],
 "Saved on this device. Waiting to sync.": [
  "Op hierdie toestel gestoor. Wag om te sinkroniseer.",
  "Kugcinwe kule divayisi. Kulinde ukuvumelaniswa."
 ],
 "Could not save.": [
  "Kon nie stoor nie.",
  "Akugcinwanga."
 ],
 "Choose a different status.": [
  "Kies ’n ander status.",
  "Khetha esinye isimo."
 ],
 "Enter a different name.": [
  "Voer ’n ander naam in.",
  "Faka elinye igama."
 ],
 "Unsynced changes will be lost forever. Remove them anyway?": [
  "Ongesinchroniseerde veranderinge sal permanent verlore gaan. Verwyder tog?",
  "Izinguquko ezingakavumelaniswa zizolahleka unomphela. Uyaqhubeka?"
 ],
 "Delete this device’s saved workspace? Online records stay unchanged.": [
  "Verwyder die gestoorde werkruimte? Aanlyn rekords bly dieselfde.",
  "Ususe indawo yokusebenza kule divayisi? Amarekhodi aku-inthanethi awashintshi."
 ],
 "Workspace changed in another tab. Lock and reopen.": [
  "Werkruimte het elders verander. Sluit en heropen.",
  "Indawo ishintshile kwelinye ikhasi. Khiya bese uvula futhi."
 ],
 "Local workspace removed.": [
  "Plaaslike werkruimte verwyder.",
  "Indawo yokusebenza isusiwe kudivayisi."
 ],
 "Use a passphrase of at least 12 characters.": [
  "Gebruik ’n wagfrase van minstens 12 karakters.",
  "Sebenzisa ibinzana elinezinhlamvu okungenani ezingu-12."
 ],
 "Preparing this device…": [
  "Toestel word voorberei…",
  "Kulungiswa idivayisi…"
 ],
 "Unlocking…": [
  "Besig om te ontsluit…",
  "Iyavulwa…"
 ],
 "Ready for offline work. Check your saved records below.": [
  "Gereed vir vanlyn werk. Gaan jou gestoorde rekords hieronder na.",
  "Usungasebenza ungaxhunyiwe. Hlola amarekhodi akho ngezansi."
 ],
 "Workspace unlocked.": [
  "Werkruimte ontsluit.",
  "Indawo ivuliwe."
 ],
 "Sign in to the original workspace to sync. Saved drafts are retained.": [
  "Meld by die oorspronklike werkruimte aan. Konsepte bly gestoor.",
  "Ngena endaweni yokuqala ukuze uvumelanise. Okusalungiswa kusagciniwe."
 ],
 "The offline access period ended. Reconnect to refresh your workspace.": [
  "Vanlyn toegang het verstryk. Koppel weer vir toegang.",
  "Isikhathi sesiphelile. Phinda uxhume."
 ],
 "Manager access is required for the saved drafts. They are still encrypted on this device.": [
  "Bestuurdertoegang word vereis. Konsepte is steeds geënkripteer op dié toestel.",
  "Kudingeka imvume yomphathi. Okusalungiswa kusabethelwe kule divayisi."
 ],
 "Checking for changes…": [
  "Soek na veranderinge…",
  "Kuhlolwa izinguquko…"
 ],
 "Workspace refreshed. No pending drafts.": [
  "Werkruimte bygewerk. Geen hangende konsepte nie.",
  "Indawo ivuselelwe. Azikho izinhlaka ezilindile."
 ],
 "Unlock your original workspace and refresh access.": [
  "Ontsluit die oorspronklike werkruimte en hernu toegang.",
  "Vula indawo yakho yokuqala uphinde uvuselele ukufinyelela."
 ],
 "The server did not confirm this draft. Retry sync.": [
  "Die bediener het nie bevestig nie. Probeer weer sinkroniseer.",
  "Iseva ayiqinisekisanga. Phinda uvumelanise."
 ],
 "Up to date. All changes confirmed online.": [
  "Op datum. Alle veranderinge is aanlyn bevestig.",
  "Konke kusesikhathini. Zonke izinguquko ziqinisekisiwe ku-inthanethi."
 ],
 "Access denied. Device storage could not be updated. Reconnect before using this workspace.": [
  "Toegang geweier. Toestelberging kon nie bygewerk word nie. Koppel weer.",
  "Ukufinyelela kunqatshiwe. Idatha ayibuyekezwanga. Phinda uxhume."
 ],
 "Access could not be confirmed. Sign in again. Encrypted drafts are retained.": [
  "Toegang kon nie bevestig word nie. Meld weer aan. Konsepte bly geënkripteer.",
  "Imvume ayiqinisekiswanga. Ngena futhi. Okusalungiswa kusabethelwe."
 ],
 "Reconnect to refresh access. Encrypted drafts are retained.": [
  "Koppel weer vir toegang. Konsepte bly geënkripteer.",
  "Phinda uxhume. Okusalungiswa kusabethelwe."
 ],
 "Changes confirmed. Refresh to see the latest records.": [
  "Veranderinge bevestig. Verfris vir die jongste rekords.",
  "Izinguquko ziqinisekisiwe. Vuselela ukuze ubone amarekhodi akamuva."
 ],
 "Stock changed.": [
  "Voorraad het verander.",
  "Isitoko sishintshile."
 ],
 "Sync paused.": [
  "Sinchronisasie onderbreek.",
  "Ukuvumelanisa kumisiwe."
 ],
 "Review the first waiting change.": [
  "Gaan die eerste verandering na.",
  "Hlola ushintsho lokuqala olulindile."
 ],
 "Hide": [
  "Versteek",
  "Fihla"
 ],
 "Enter a name or description.": [
  "Voer ’n naam of beskrywing in.",
  "Faka igama noma incazelo."
 ],
 "Enter an amount from 0.01 to 100000000 with up to two decimal places.": [
  "Voer ’n bedrag van 0,01 tot 100000000 met hoogstens twee desimale in.",
  "Faka inani elisuka ku-0,01 liye ku-100000000 elinezinombolo ezifika kwezimbili ngemva kwekhoma."
 ],
 "left": [
  "oor",
  "kusele"
 ],
 "Only some records are on this device.": [
  "Net sommige rekords is op dié toestel.",
  "Amanye amarekhodi kuphela akule divayisi."
 ],
 "Reconnect to check for more records.": [
  "Koppel weer om vir meer rekords te kyk.",
  "Phinda uxhume uhlole amanye amarekhodi."
 ],
 "Edit could not be confirmed. Check the current record before retrying. Draft retained.": [
  "Wysiging nie bevestig nie. Gaan die huidige rekord na. Konsep gestoor.",
  "Ushintsho aluqinisekisiwe. Hlola irekhodi lamanje. Okusalungiswa kugciniwe."
 ],
 "Customer is unavailable in this workspace": [
  "Kliënt is nie hier beskikbaar nie",
  "Ikhasimende alitholakali lapha"
 ],
 "This browser does not support safe offline writes. Use a current browser.": [
  "Hierdie blaaier kan nie veilig vanlyn stoor nie. Gebruik ’n bygewerkte blaaier.",
  "Lesi siphequluli asikwazi ukugcina ngokuphephile. Sebenzisa esibuyekeziwe."
 ],
 "Enterprise or an active trial is required for offline access": [
  "Vanlyn toegang vereis Enterprise of ’n aktiewe proeftydperk",
  "Udinga i-Enterprise noma isikhathi sokulinga ukuze usebenze ungaxhunyiwe"
 ]
};
const t=value=>{
 if(typeof value!=="string"||lang==="en")return value;
 const k=value.trim(),dict=Object.hasOwn(phrases,k)?phrases:copy;
 return Object.hasOwn(dict,k)?value.replace(k,()=>dict[k][lang==="af"?0:1]):value;
};
// Translate interface text before rendering. Customer names and notes stay untouched.
document.documentElement.lang=lang;
if(lang!=="en"){
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 while(walker.nextNode())walker.currentNode.nodeValue=t(walker.currentNode.nodeValue);
 $("pass").placeholder=t("At least 12 characters");
 language.setAttribute("aria-label",t("Language"));
}
const pack=b=>btoa(Array.from(b,x=>String.fromCharCode(x)).join("")),unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let key=null,salt=null,state=null,version=null,busy=false,generation=0,timer,leaseTimer;
let retryTimer,retryCount=0;
const retryDelays=[10000,30000,60000];
let edit=null,prepared=false,conflict=null,paused=false,uploading=false,recordSource=null;
const manages=s=>["owner","admin","manager"].includes(s.role);
const say=(msg,kind="info")=>{
 const el=$("status");el.dataset.kind=kind;el.textContent=t(msg);
};
function showError(field,message){
 say(message,"error");
 field.focus();
 field.setCustomValidity(t(message));field.reportValidity();field.setCustomValidity("");
}
// When the worker serves the offline shell for a failed navigation, the
// address is still the requested page. The phone may still report Wi-Fi.
let reachable=location.pathname==="/offline-workspace.html"?null:false;
function connection(result){
 if(typeof result==="boolean"||result===null)reachable=result;
 const online=navigator.onLine&&reachable===true;
 $("connection").dataset.online=String(online);
 $("connection").textContent=t(!navigator.onLine?"Offline":online?"Online":reachable===null?"Checking connection":"No connection");
 $("setup").disabled=busy||!navigator.onLine||prepared;
 $("unlock").disabled=busy||!prepared;
 if(!prepared)$("accessDescription").textContent=t(navigator.onLine&&reachable!==false?
   "Save a copy of your records while you have signal. You can work for up to 8 hours offline.":
   "Connect to the internet and sign in once to prepare this device.");
 if(state)updateControls();
}
function access(){
 try{prepared=!!localStorage.getItem(store)}catch{
   say("Allow device storage to use offline mode.","error");
   $("setup").disabled=$("unlock").disabled=true;return;
 }
 $("accessTitle").textContent=t(prepared?"Unlock your saved workspace":"Get ready before you leave");
 $("accessTitle").textContent=t(prepared?"Unlock saved workspace":"Get ready before you leave");
 $("accessDescription").textContent=t("Use the offline passphrase you created on this device.");
 $("passLabel").textContent=t(prepared?"Offline passphrase":"Create an offline passphrase");
 $("passHint").textContent=t(prepared?"Your sign-in password cannot unlock this copy.":"Use something different from your sign-in password.");
 $("setup").hidden=prepared;$("unlock").hidden=!prepared;
 $("pass").autocomplete=prepared?"current-password":"new-password";
 $("pass").disabled=busy;
 connection();
}
function resetEdit(){
 if($("edit").open)$("edit").close();
 edit=null;$("editor").reset();$("editName").textContent=$("editHint").textContent="";
}
function lock(){
 generation++;clearTimeout(timer);clearTimeout(leaseTimer);cancelRetry();
 key=state=salt=version=conflict=recordSource=null;
 busy=uploading=paused=false;
 resetEdit();stock?.reset();
 $("lockedLayout").hidden=false;$("workspace").hidden=true;
 $("pass").type="password";$("pass").value="";
 $("showPass").textContent=t("Show");$("showPass").setAttribute("aria-pressed","false");
 for(const id of ["records","pending","customer","lease","title","coverage","statPending","statJobs","statCustomers","statQuotes","statInvoices"])$(id).replaceChildren();
 $("draft").reset();$("device").open=false;
 say("Workspace locked.");access();
}
function touch(){if(!state)return;clearTimeout(timer);timer=setTimeout(lock,300000)}
async function derive(pass,s){const m=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveKey"]);return crypto.subtle.deriveKey({name:"PBKDF2",salt:s,iterations:600000,hash:"SHA-256"},m,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);}
async function save(next,g){const k=key,iv=crypto.getRandomValues(new Uint8Array(12));const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(store)},k,enc.encode(JSON.stringify(next)));if(g!==generation)throw Error("Workspace locked");const record=JSON.stringify({salt:pack(salt),iv:pack(iv),data:pack(new Uint8Array(bytes))});
if(!navigator.locks)throw Error("This browser does not support safe offline writes. Use a current browser.");
await navigator.locks.request(store,()=>{if(g!==generation||localStorage.getItem(store)!==version)throw Error("Workspace changed in another tab. Lock and reopen.");localStorage.setItem(store,record);version=record;state=next;});}

async function request(url,options){
 const g=generation;
 let r,data;
 try{
   r=await fetch(url,{cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(20000),...options});
   if(g!==generation)throw Error("Workspace locked.");
   data=r.headers.get("content-type")?.includes("application/json")?await r.json():null;
 }catch{
   if(g!==generation)throw Error("Workspace locked.");
   connection(false);
   // A lost response body is also a transport failure. Do not automatically
   // retry an explicit HTTP rejection, including permission or stock conflicts.
   throw Object.assign(Error("Check your signal and try again."),
     r&&!r.ok?{status:r.status}:{transientNetwork:true});
 }
 if(g!==generation)throw Error("Workspace locked.");
 connection(r.status<500);
 if(!r.ok||!data)throw Object.assign(Error(data?.error||"Sign in online and reopen this workspace."),{status:r.status});
 return data;
}
function cancelRetry(reset=true){
 clearTimeout(retryTimer);retryTimer=undefined;
 if(reset)retryCount=0;
}
function scheduleRetry(g){
 if(g!==generation||!state?.queue.length||!validLease(state.snapshot)||!navigator.onLine||retryCount>=retryDelays.length)return;
 cancelRetry(false);
 retryTimer=setTimeout(()=>{
   retryTimer=undefined;
   if(g!==generation||!state?.queue.length||!validLease(state.snapshot)||!navigator.onLine||busy||edit)return;
   retryCount++;
   void sync(false,true);
 },retryDelays[retryCount]);
}
function element(tag,text){const el=document.createElement(tag);el.textContent=text;return el}
function validLease(s){return Date.now()<s.expires&&Date.now()>=s.expires-8*3600000}
function scheduleExpiry(s){
 clearTimeout(leaseTimer);
 if(!validLease(s))return;
 leaseTimer=setTimeout(()=>{
   if(state?.snapshot!==s)return;
   if(validLease(s)){scheduleExpiry(s);return}
   lock();say("Offline access expired. Reconnect to refresh. Saved drafts are retained.","wait");
 },Math.max(1,s.expires-Date.now()));
}
function clock(){
 if(!state)return;
 const s=state.snapshot;
 if(!validLease(s)){$("lease").textContent=t("Reconnect and sync to refresh access.");return}
 const min=Math.ceil((s.expires-Date.now())/60000);
 const time=new Date(s.expires).toLocaleTimeString("en-ZA",{hour:"2-digit",minute:"2-digit",hour12:false});
 $("lease").textContent=t("Available until")+" "+time+" · "+Math.floor(min/60)+"h "+(min%60)+"m "+t("left");
}
function updateControls(){
 const valid=!!state&&validLease(state.snapshot);
 $("sync").disabled=busy||!navigator.onLine;
 $("sync").textContent=t(uploading?"Syncing…":paused?"Retry sync":"Sync now");
 $("saveDraft").disabled=$("applyEdit").disabled=busy||!valid;
 $("clearVault").disabled=busy;
 $("workspace").setAttribute("aria-busy",String(busy));
 for(const el of document.querySelectorAll("#records button,#pending button"))el.disabled=busy;
 if(stockAPI)$("stockForm").inert=busy||!valid;
}
const jobLabels={scheduled:"Scheduled","in-progress":"In progress",completed:"Completed",cancelled:"Cancelled"};
const statusName=value=>t(jobLabels[value]||value||"");
function describe(d){
 if(d.kind==="register"&&stock)return stock.detail(d);
 const title={customer:"Customer",job:"Job",quote:"Quote",invoice:"Invoice",job_status:"Job status",customer_name:"Customer name"};
 const change=d.kind==="job_status"?" → "+statusName(d.patch.status):d.kind==="customer_name"?" → "+d.patch.name:"";
 return t(title[d.kind]||"Draft")+" · "+d.name+change;
}
function pending(valid){
 const box=$("pending");
 box.hidden=!valid;
 box.replaceChildren();
 if(!valid)return;
 box.append(element("h3",t("Pending")+": "+state.queue.length));
 if(!state.queue.length){
   box.append(element("small",t("No saved changes waiting to sync.")));return;
 }
 box.append(element("small",t("Saved on this device. Keep this page open when you reconnect.")));
 for(const d of state.queue){
   const item=element("article",describe(d));
   if(paused&&d===state.queue[0]){
     const note=element("div",t("Check this item first. Retry sync instead of creating it again."));
     note.className="review";
     if(conflict===d.id&&["job_status","customer_name"].includes(d.kind)){
       const job=d.kind==="job_status";
       const row=(job?state.snapshot.jobs:state.snapshot.customers).find(x=>x.id===d.target);
       if(row){
         note.textContent=t("Last online copy")+" · "+(job?statusName(row.status):row.name);
         note.append(element("div",t("On this device")+" · "+(job?statusName(d.patch.status):d.patch.name)));
         note.append(element("div",t("Check with your team before discarding your change.")));
       }
     }
     item.append(note);
   }
   const remove=element("button",t("Discard this change"));
   remove.className="danger";remove.type="button";remove.onclick=()=>discard(d.id);item.append(remove);
   if(!busy&&conflict===d.id&&d.kind==="register")stock?.resolve(d,item);
   box.append(item);
 }
}
function records(s){
 const manage=manages(s);
 const picked=$("customer").value;
 const open=new Map(Array.from($("records").children).map(el=>[el.id,{open:el.open,n:Number(el.dataset.n)}]));
 const customerNames=new Map(s.customers.map(c=>[c.id,c.name]));
 const customerLabel=x=>customerNames.has(x.customer_id)?" · "+customerNames.get(x.customer_id):"";
 const money=n=>s.business.currency_code+" "+Number(n).toFixed(2);
 const queued=new Map(state.queue.filter(d=>d.target).map(d=>[d.target,d]));
 function invoiceLabel(x){
   const total=Number(x.total),paid=Number(x.amount_paid);
   const info=x.amount_paid!=null&&Number.isFinite(paid)&&Number.isFinite(total)&&!["draft","cancelled","void"].includes(x.status)
    ?" · "+t("Paid")+" "+money(paid)+" · "+t(paid>total?"Credit":"Due")+" "+money(Math.abs(Math.round(total*100)-Math.round(paid*100))/100):"";
   return x.invoice_number+customerLabel(x)+" · "+statusName(x.status)+" · "+money(total)+info;
 }
 if(manage){
   const opts=s.customers.map(c=>new Option(c.name,c.id));
   for(const d of state.queue.filter(x=>x.kind==="customer"))opts.push(new Option(d.name+" ("+t("pending")+")",d.id));
   $("customer").replaceChildren(...opts);
   if(picked&&opts.some(o=>o.value===picked))$("customer").value=picked;
 }
 $("records").replaceChildren();
 for(const [label,items,format] of [
   ["Customers",s.customers,x=>x.name],
   ["Jobs",s.jobs,x=>x.title+customerLabel(x)+" · "+statusName(x.status)+(x.scheduled_date?" · "+x.scheduled_date:"")],
   ["Quotes",s.quotes,x=>x.quote_number+customerLabel(x)+" · "+statusName(x.status)+" · "+money(x.total)],
   ["Invoices",s.invoices,invoiceLabel]
 ]){
   if(!manage&&["Quotes","Invoices"].includes(label))continue;
   const group=document.createElement("details");
   group.id=label;group.open=open.get(label)?.open||false;
   group.append(element("summary",t(label)+" ("+items.length+")"));
   if(!items.length)group.append(element("small",t("No records downloaded in this section.")));
   let cursor=0;
   function append(limit){
     const chunk=document.createDocumentFragment();
     for(const row of items.slice(cursor,limit)){
       const item=element("article",format(row));
       if(queued.has(row.id))item.append(element("small",t("Waiting to sync")+" · "+describe(queued.get(row.id))));
       else if(label==="Jobs"||label==="Customers"&&manage){
         const btn=element("button",t(label==="Jobs"?"Change job status":"Edit customer name"));
         btn.type="button";btn.onclick=()=>editRow(label,row);item.append(btn);
       }
       chunk.append(item);
     }
     cursor=Math.min(items.length,limit);
     group.dataset.n=String(cursor);
     if(cursor<items.length){
       const more=element("button",t("Show more"));
       more.onclick=()=>{more.remove();append(cursor+25)};
       chunk.append(more);
     }
     group.append(chunk);
   }
   append(open.get(label)?.n||25);
   $("records").append(group);
 }
}
function render(){
 if(!state)return;
 const s=state.snapshot,valid=validLease(s),manage=manages(s);
 scheduleExpiry(s);clock();
 $("lockedLayout").hidden=true;$("workspace").hidden=false;
 $("stats").hidden=$("columns").hidden=!valid;
 $("quoteStat").hidden=$("invoiceStat").hidden=$("changes").hidden=!manage;
 $("shortcuts").hidden=!valid||!manage;
 $("title").textContent=valid?s.business.name:t("Offline workspace expired");
 for(const [id,count] of [["statPending",state.queue.length],["statCustomers",s.customers.length],["statJobs",s.jobs.length],["statQuotes",s.quotes.length],["statInvoices",s.invoices.length]])$(id).textContent=valid?String(count):"—";
 const partial=Object.entries(s.recordCounts||{}).filter(([k,n])=>Array.isArray(s[k])&&n>s[k].length).map(([k,n])=>s[k].length+"/"+n+" "+t(k[0].toUpperCase()+k.slice(1)));
 $("coverage").textContent=!valid?"":partial.length?t("Only some records are on this device.")+" "+partial.join(", "):!s.recordCounts?t("Reconnect to check for more records."):"";
 if(valid&&recordSource!==state){records(s);recordSource=state}
 if(!valid){$("records").replaceChildren();$("customer").replaceChildren();recordSource=null;resetEdit()}
 stock?.render(valid&&manage?state:null);
 if(stock)$("stockLink").hidden=$("stockPanel").hidden;
 pending(valid);updateControls();toggle();
}
function toggle(){
 const k=$("kind").value,amount=k==="quote"||k==="invoice";
 $("customerLabel").hidden=k==="customer";$("amountLabel").hidden=!amount;
 $("notesLabel").hidden=k!=="job"&&k!=="quote";
 $("nameText").textContent=t(k==="customer"?"Customer name":k==="job"?"Job title":"Description");
 $("draftHelp").textContent=t(k!=="customer"&&!$("customer").options.length?"Save a customer first.":amount?"Review and issue online. Tax is calculated when you sync.":"Your team sees saved changes after sync.");
}
function failure(e){
 if(e.name==="QuotaExceededError")return t("Device storage is full. Free up space without clearing FieldHero data.");
 if(e.name==="OperationError")return t("Could not unlock. Check your offline passphrase and try again.");
 if(e.name==="SecurityError")return t("Allow device storage to use offline mode.");
 return t(e.message||"Please try again.");
}
async function discard(id){
 if(busy||!state||!validLease(state.snapshot))return;
 if(state.queue.some(d=>d.kind!=="customer"&&d.customerId===id)){
   say("A pending draft uses this customer. Sync or discard the dependent draft first.","error");return;
 }
 if(!confirm(t("Discard this change from this device? This cannot undo a change already saved online.")))return;
 const g=generation;busy=true;updateControls();
 try{
   await save({...state,queue:state.queue.filter(d=>d.id!==id)},g);
   if(g!==generation)return;
   if(id===conflict)conflict=null;
   if(!state.queue.length)paused=false;
   say("Local change discarded.");
 }catch(e){if(g===generation)say(failure(e),"error")}
 finally{if(g===generation){busy=false;render()}}
}
async function enqueue(input,replace=false){
 if(!state||busy||!validLease(state.snapshot))return false;
 const s=state.snapshot;
 if(!manages(s)&&input.kind!=="job_status")return false;
 if(!replace&&state.queue.length>=200){say("Sync existing drafts first.","error");return false}
 if(replace&&(input.id!==conflict||input.id!==state.queue[0]?.id))return false;
 const d=replace?input:{...input,id:crypto.randomUUID(),userId:s.userId,businessId:s.businessId};
 const g=generation;
 busy=true;updateControls();
 let saved=false;
 try{
   const queue=replace?[d,...state.queue.slice(1)]:[...state.queue,d];
   await save({...state,queue},g);
   if(g!==generation)return false;
   if(replace)conflict=null;
   saved=true;touch();
   say("Saved on this device. Waiting to sync.","wait");
   return true;
 }catch(e){
   if(g===generation){
     const message=t("Could not save.")+" "+failure(e);
     if(edit)$("editHint").textContent=message;else say(message,"error");
   }
   return false;
 }finally{
   if(g===generation){
     busy=false;
     if(saved)render();else updateControls();
     if(saved&&navigator.onLine&&(!paused||replace))setTimeout(()=>{if(g===generation)void sync()},0);
   }
 }
}
const stock=stockAPI?.install({
 current:()=>state&&validLease(state.snapshot)&&state.snapshot.register?state:null,
 translate:t,submit:d=>enqueue(d),review:d=>enqueue(d,true)
});
function editRow(label,row){
 if(!state||busy||!validLease(state.snapshot))return;
 const job=label==="Jobs";
 if(!job&&!manages(state.snapshot)||state.queue.some(d=>d.target===row.id))return;
 edit={job,row};
 $("editTitle").textContent=t(job?"Change job status":"Edit customer name");
 $("editName").textContent=job?row.title:row.name;
 $("statusLabel").hidden=!job;$("renameLabel").hidden=job;
 $("jobStatus").value=row.status||"scheduled";$("rename").value=row.name||"";
 $("editHint").textContent="";$("edit").showModal();
}
$("cancelEdit").onclick=resetEdit;
$("edit").oncancel=()=>{if(!busy)resetEdit()};
$("editor").onsubmit=async e=>{
 e.preventDefault();if(!edit||busy||!state)return;
 const {row,job}=edit;
 const value=job?$("jobStatus").value:$("rename").value.trim();
 if(!value||value===(job?row.status:row.name)){$("editHint").textContent=t(job?"Choose a different status.":"Enter a different name.");return}
 const saved=await enqueue({kind:job?"job_status":"customer_name",target:row.id,name:job?row.title:row.name,
   base:job?{status:row.status}:{name:row.name},patch:job?{status:value}:{name:value}});
 if(saved)resetEdit();
};
async function clearVault(){
 if(!state||busy)return;
 if(state.queue.length&&!confirm(t("Unsynced changes will be lost forever. Remove them anyway?")))return;
 if(!confirm(t("Delete this device’s saved workspace? Online records stay unchanged.")))return;
 const g=generation;busy=true;
 try{
   await navigator.locks.request(store,()=>{
     if(g!==generation||localStorage.getItem(store)!==version)throw Error("Workspace changed in another tab. Lock and reopen.");
     localStorage.removeItem(store);
   });
   if(g===generation){lock();say("Local workspace removed.")}
 }catch(e){if(g===generation)say(failure(e),"error")}
 finally{if(g===generation)busy=false}
}
async function open(){
 if(busy||state)return;
 const pass=$("pass").value;
 if(pass.length<12){showError($("pass"),"Use a passphrase of at least 12 characters.");return}
 const setup=!prepared,g=++generation;
 busy=true;access();$("pass").value="";
 say(setup?"Preparing this device…":"Unlocking…");
 try{
   const raw=localStorage.getItem(store);
   if(setup===!!raw)throw Error("Workspace changed in another tab. Lock and reopen.");
   const record=raw?JSON.parse(raw):null;
   const nextSalt=record?unpack(record.salt):crypto.getRandomValues(new Uint8Array(16));
   const nextKey=await derive(pass,nextSalt);
   if(g!==generation)return;
   const next=record?JSON.parse(dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unpack(record.iv),additionalData:enc.encode(store)},nextKey,unpack(record.data)))):{snapshot:await request("/api/offline"),queue:[]};
   if(g!==generation)return;
   if(setup&&!validLease(next.snapshot))throw Error("Reconnect and sync to refresh access.");
   salt=nextSalt;key=nextKey;version=raw;
   if(setup)await save(next,g);else state=next;
   if(g!==generation)return;
   prepared=true;touch();
   say(!validLease(state.snapshot)?"Reconnect and sync to refresh access.":state.queue.length?"Saved on this device. Waiting to sync.":setup?"Ready for offline work. Check your saved records below.":"Workspace unlocked.",state.queue.length?"wait":"ok");
 }catch(e){
   if(g!==generation)return;
   lock();say(e.status===401?"Sign in online and reopen this workspace.":failure(e),"error");return;
 }
 if(g!==generation)return;
 busy=false;
 if(navigator.onLine&&!setup)void sync(true);else render();
}
async function refreshSnapshot(snap,g){
 const fresh=await request("/api/offline?business="+encodeURIComponent(snap.businessId));
 if(g!==generation)return false;
 if(fresh.userId!==snap.userId||fresh.businessId!==snap.businessId){lock();say("Sign in to the original workspace to sync. Saved drafts are retained.","error");return false}
 if(!validLease(fresh)){lock();say("The offline access period ended. Reconnect to refresh your workspace.","error");return false}
 if(!manages(fresh)&&state.queue.some(d=>d.kind!=="job_status")){
   lock();say("Manager access is required for the saved drafts. They are still encrypted on this device.","error");return false;
 }
 await save({...state,snapshot:fresh},g);
 return g===generation;
}
async function sync(opening=false,retrying=false){
 if(!state||busy||!navigator.onLine||edit)return;
 cancelRetry(!retrying);
 busy=uploading=true;conflict=null;paused=false;
 const g=generation,snap=state.snapshot,total=state.queue.length;
 if(!opening)updateControls();
 say("Checking for changes…");
 try{
   if(!await refreshSnapshot(snap,g))return;
   if(!total){say("Workspace refreshed. No pending drafts.","ok");return}
   while(state.queue.length){
     const d=state.queue[0];
     if(!validLease(state.snapshot)||d.businessId!==snap.businessId||d.userId!==snap.userId)throw Error("Unlock your original workspace and refresh access.");
     say(t("Syncing…")+" "+(total-state.queue.length+1)+" / "+total);
     const receipt=await request("/api/offline",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)});
     if(g!==generation)return;
     if(receipt?.id!==d.id||receipt.saved===false||receipt.error)throw Error("The server did not confirm this draft. Retry sync.");
     // A lost response or a failed local write keeps the same ID for the next attempt.
     const snapshot=stockAPI?stockAPI.advance(state.snapshot,d):state.snapshot;
     await save({...state,snapshot,queue:state.queue.slice(1)},g);
     if(g!==generation)return;
   }
   if(await refreshSnapshot(snap,g))say("Up to date. All changes confirmed online.","ok");
 }catch(e){
   if(g!==generation)return;
   if(e.status===401||e.status===403){
     if(e.status===403){
       try{await save({...state,snapshot:{...state.snapshot,expires:0}},g)}
       catch{if(g===generation){lock();say("Access denied. Device storage could not be updated. Reconnect before using this workspace.","error")}return}
     }
     if(g===generation){lock();say("Access could not be confirmed. Sign in again. Encrypted drafts are retained.","error")}
   }else if(opening&&!validLease(state.snapshot)){
     lock();say("Reconnect to refresh access. Encrypted drafts are retained.","error");
   }else if(total&&!state.queue.length){
     paused=true;say("Changes confirmed. Refresh to see the latest records.","wait");
   }else{
     paused=true;
     const first=state.queue[0];
     if(first&&e.status===409&&(first.kind!=="register"||e.message.startsWith("Stock changed.")))conflict=first.id;
     say(t("Sync paused.")+" "+(first?t("Review the first waiting change.")+" ":"")+failure(e),"wait");
     // Wi-Fi can lose internet access without an offline event. Retry the same
     // operation ID a bounded number of times after transient transport errors.
     if(e.transientNetwork===true)scheduleRetry(g);
   }
 }finally{
   if(g===generation){busy=uploading=false;render()}
 }
}
$("showPass").onclick=()=>{
 const show=$("pass").type==="password";
 $("pass").type=show?"text":"password";
 $("showPass").textContent=t(show?"Hide":"Show");$("showPass").setAttribute("aria-pressed",String(show));
};
$("pass").onkeydown=e=>{
 if(e.key==="Enter"&&!e.isComposing){
   e.preventDefault();
   if(!e.repeat&&!$(prepared?"unlock":"setup").disabled)void open();
 }
};
$("access").onsubmit=e=>{e.preventDefault();void open()};
$("clearVault").onclick=clearVault;$("lock").onclick=lock;
$("sync").onclick=()=>sync();$("kind").onchange=toggle;
$("draft").onsubmit=async e=>{
 e.preventDefault();
 if(busy||!state||!validLease(state.snapshot))return;
 const kind=$("kind").value,name=$("name").value.trim();
 if(!name)return showError($("name"),"Enter a name or description.");
 if(kind!=="customer"&&!$("customer").value)return showError($("customer"),"Save a customer first.");
 const financial=kind==="quote"||kind==="invoice";
 const amount=financial?$("amount").value.trim().replace(",","."):"";
 if(financial&&(!/^\d+(\.\d{1,2})?$/.test(amount)||Number(amount)<=0||Number(amount)>100000000))
   return showError($("amount"),"Enter an amount from 0.01 to 100000000 with up to two decimal places.");
 const saved=await enqueue({kind,name,customerId:kind==="customer"?"":$("customer").value,amount,notes:$("notesLabel").hidden?"":$("notes").value.trim()});
 if(saved){$("draft").reset();toggle()}
};
for(const button of document.querySelectorAll("[data-go]"))button.onclick=()=>{
 const target=$(button.dataset.go);
 if(!state||!validLease(state.snapshot)||!target||target.hidden)return;
 if(target.tagName==="DETAILS")target.open=true;
 target.scrollIntoView({block:"start"});
};
window.addEventListener("online",()=>{connection(null);void sync()});
window.addEventListener("offline",()=>{cancelRetry();connection(false);if(state?.queue.length)say("Saved on this device. Waiting to sync.","wait")});
window.addEventListener("storage",e=>{if(e.key===null||e.key===store||e.key==="fh-offline-lock")lock()});
document.addEventListener("visibilitychange",()=>{if(document.hidden)lock()});
window.addEventListener("pagehide",lock);
for(const event of ["input","pointerdown","keydown"])document.addEventListener(event,touch);
setInterval(clock,15000);
access();toggle();
})();
