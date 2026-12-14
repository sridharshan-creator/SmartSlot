import {Component,useEffect,useRef,useState} from "react";
import {Link} from "react-router-dom";
import {CalendarX,CalendarDays,Clock,House,ArrowLeft,RefreshCw,WifiOff,AlertCircle} from "lucide-react";

export function ErrorPage({code=404,detail,onRetry,checking=false,offline=false,recovered=false,standalone=false}){
 const missing=code===404,unavailable=code===503;
 const Icon=missing?CalendarX:unavailable?WifiOff:AlertCircle;
 const title=missing?"This slot doesn't exist.":unavailable?(recovered?"You're back online.":offline?"You're offline.":"We'll be back shortly."):"Something went wrong.";
 const description=detail||(missing?"The page you're looking for may have moved, or the link may be incorrect. Find another available slot on SmartSlot.":unavailable?(recovered?"The service is responding again. Reload to continue.":offline?"Check your internet connection and try again.":"SmartSlot can't connect to its service right now. Please try again shortly."):"We couldn't load this page. Try refreshing or return to the homepage.");
 return <section className="status-page card" data-no-scroll-reveal>
   <div className="status-art" aria-hidden="true"><div className="status-orbit"/><div className="status-orbit inner"/><span className="status-satellite status-calendar"><CalendarDays size={22}/></span><span className="status-satellite status-clock"><Clock size={21}/></span><div className="status-emblem"><Icon size={43} strokeWidth={1.5}/></div><span className="status-code">{code}</span></div>
   <div className="status-copy"><span className="eyebrow">{missing?"404 / Page not found":unavailable?"503 / Service unavailable":"500 / Application error"}</span><h1>{title}</h1><p>{description}</p><div className="status-actions">{missing?<><Link to="/" className="btn"><House size={17}/> Back to home</Link><button type="button" className="btn-ghost" onClick={()=>{if(window.history.state?.idx>0)window.history.back();else window.location.assign("/")}}><ArrowLeft size={17}/> Go back</button></>:<><button className="btn" type="button" disabled={checking} onClick={onRetry||(()=>window.location.reload())}><RefreshCw size={17} className={checking?"status-retrying":""}/>{checking?"Checking connection…":recovered?"Reload SmartSlot":"Try again"}</button>{!standalone&&<Link to="/" className="btn-ghost"><House size={17}/> Home</Link>}</>}</div>{standalone&&<p className="status-note">Reloading may discard unsaved changes. Booking requests are never resubmitted automatically.</p>}</div>
 </section>
}
export class PageErrorBoundary extends Component{
 constructor(props){super(props);this.state={failed:false}}
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(error){console.error("SmartSlot page error",error)}
 render(){return this.state.failed?<ErrorPage code={500}/>:this.props.children}
}

// Validate service reachability independently of an individual failed operation.
// A busy booking transaction or an isolated API error must not take the app down.
export function ServiceAvailability(){
 const [failure,setFailure]=useState(null),[checking,setChecking]=useState(false),[recovered,setRecovered]=useState(false);
 const dialog=useRef(null),probeRef=useRef(null);
 useEffect(()=>{
   let active=true,controller=null,lastCheck=0,timeout=null;
   async function probe(force=false){
     if(controller||(!force&&Date.now()-lastCheck<3000))return;
     lastCheck=Date.now();
     if(!navigator.onLine){setFailure("offline");setRecovered(false);return}
     controller=new AbortController();
     const signal=controller.signal;
     timeout=setTimeout(()=>controller?.abort(),5000);
     if(force)setChecking(true);
     try{
       const res=await fetch("/api/health",{cache:"no-store",signal,headers:{Accept:"application/json"}});
       const data=res.ok?await res.json():null;
       if(!active)return;
       if(!res.ok||data?.status!=="ok")throw Error("Service unavailable");
       if(force)setRecovered(true);
     }catch{
       if(active){setFailure(navigator.onLine?"server":"offline");setRecovered(false)}
     }finally{clearTimeout(timeout);controller=null;if(active)setChecking(false)}
   }
   probeRef.current=()=>probe(true);
   const check=()=>probe(false);
   const offline=()=>{setFailure("offline");setRecovered(false)};
   window.addEventListener("smartslot-service-check",check);
   window.addEventListener("offline",offline);
   if(!navigator.onLine)offline();else check();
   return()=>{active=false;controller?.abort();clearTimeout(timeout);probeRef.current=null;window.removeEventListener("smartslot-service-check",check);window.removeEventListener("offline",offline)};
 },[]);
 useEffect(()=>{
   const el=dialog.current;
   if(failure&&el&&!el.open)el.showModal();
 },[failure]);
 if(!failure)return null;
 return <dialog ref={dialog} className="service-unavailable-dialog" aria-label="SmartSlot service unavailable" onCancel={e=>e.preventDefault()}><ErrorPage code={503} standalone offline={failure==="offline"} recovered={recovered} checking={checking} onRetry={()=>recovered?window.location.reload():probeRef.current?.()}/></dialog>
}
