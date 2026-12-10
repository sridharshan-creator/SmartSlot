import {CalendarCheck} from "lucide-react";
export default function LoadingScreen({message="Preparing your workspace",full=false}){
 return <div className={"smart-loading"+(full?" smart-loading-full":"")} role="status" aria-live="polite" aria-label={message}><div className="smart-loading-content"><div className="smart-loading-orbit" aria-hidden="true"><span className="loading-ring ring-outer"/><span className="loading-ring ring-inner"/><span className="loading-brand"><CalendarCheck size={37} strokeWidth={1.7}/></span></div><div className="loading-wordmark" aria-hidden="true">SmartSlot</div><p>{message}…</p><div className="loading-track" aria-hidden="true"><span/></div></div></div>
}
