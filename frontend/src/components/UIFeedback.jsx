import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState} from "react";
import {Moon,Sun,CheckCircle2,AlertCircle,X,HelpCircle} from "lucide-react";
import {attachConfirmation} from "../uiFeedback";

const ThemeContext=createContext(null);
const getMode=()=>{try{return localStorage.getItem("smartslot-theme")==="night"?"night":"emerald"}catch{return "emerald"}};
export function ThemeProvider({children}){
 const [mode,setMode]=useState(getMode);
 useLayoutEffect(()=>{document.documentElement.dataset.theme=mode;try{localStorage.setItem("smartslot-theme",mode)}catch{}},[mode]);
 useEffect(()=>{const sync=e=>{if(e.key==="smartslot-theme")setMode(e.newValue==="night"?"night":"emerald")};window.addEventListener("storage",sync);return()=>window.removeEventListener("storage",sync)},[]);
 return <ThemeContext.Provider value={{mode,toggle:()=>setMode(v=>v==="night"?"emerald":"night")}}>{children}</ThemeContext.Provider>;
}
export function ThemeToggle(){
 const {mode,toggle}=useContext(ThemeContext),night=mode==="night";
 return <button type="button" className="btn-ghost theme-toggle" aria-pressed={night} aria-label={night?"Switch to Emerald theme":"Enable night mode"} title={night?"Emerald theme":"Night mode"} onClick={toggle}>{night?<Sun size={18}/>:<Moon size={18}/>}</button>;
}
export function FeedbackHost(){
 const [request,setRequest]=useState(null),[messages,setMessages]=useState([]);
 const dialog=useRef(null),cancelButton=useRef(null),pending=useRef(null),previousFocus=useRef(null),timers=useRef(new Map()),counter=useRef(0);
 const dismiss=id=>{clearTimeout(timers.current.get(id));timers.current.delete(id);setMessages(v=>v.filter(x=>x.id!==id))};
 const finish=value=>{
   const resolve=pending.current;pending.current=null;
   if(dialog.current?.open)dialog.current.close();
   setRequest(null);
   const previous=previousFocus.current;previousFocus.current=null;
   if(previous?.isConnected)previous.focus({preventScroll:true});
   resolve?.(value);
 };
 useEffect(()=>{
   const detach=attachConfirmation(options=>new Promise(resolve=>{
     if(pending.current){resolve(false);return}
     pending.current=resolve;previousFocus.current=document.activeElement;setRequest(options);
   }));
   const receive=e=>{
     const {message,type}=e.detail||{};if(!message)return;
     const id=++counter.current;
     // Keep a bounded queue and do not announce polling updates.
     setMessages(v=>[...v.slice(-3),{id,message,type}]);
     timers.current.set(id,setTimeout(()=>dismiss(id),type==="error"?7000:4500));
   };
   window.addEventListener("smartslot-toast",receive);
   return()=>{detach();window.removeEventListener("smartslot-toast",receive);pending.current?.(false);pending.current=null;timers.current.forEach(clearTimeout);timers.current.clear()};
 },[]);
 useLayoutEffect(()=>{
   if(request&&dialog.current&&!dialog.current.open){dialog.current.showModal();cancelButton.current?.focus()}
 },[request]);
 return <>
  <dialog ref={dialog} className="smart-confirm" aria-labelledby="smart-confirm-title" aria-describedby="smart-confirm-message" onCancel={e=>{e.preventDefault();finish(false)}} onClose={()=>{if(pending.current&&!dialog.current?.open)finish(false)}} onClick={e=>{if(e.target===dialog.current)finish(false)}}>
   {request&&<div className="smart-confirm-inner"><div className="flex items-center gap-3"><HelpCircle size={24}/><h2 id="smart-confirm-title" className="section-title">{request.title||"Confirm action"}</h2></div><p id="smart-confirm-message">{request.message}</p><div className="flex flex-wrap justify-end gap-2"><button ref={cancelButton} type="button" className="btn-ghost" onClick={()=>finish(false)}>{request.cancelLabel||"Go back"}</button><button type="button" className="btn" onClick={()=>finish(true)}>{request.confirmLabel||"Confirm"}</button></div></div>}
  </dialog>
  <div className="toast-stack" aria-label="Action feedback">{messages.map(m=><div key={m.id} className={"smart-toast "+(m.type==="error"?"toast-error":"toast-success")}><div role={m.type==="error"?"alert":"status"} className="flex items-start gap-2 min-w-0">{m.type==="error"?<AlertCircle size={20}/>:<CheckCircle2 size={20}/>}<span>{m.message}</span></div><button type="button" className="toast-close" aria-label="Dismiss message" onClick={()=>dismiss(m.id)}><X size={17}/></button></div>)}</div>
 </>;
}
