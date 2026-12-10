import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState} from "react";

const EffectsContext=createContext(null);
const media="(prefers-reduced-motion: reduce)";
export function LiveEffectsProvider({children}){
 const [reduce,setReduce]=useState(()=>window.matchMedia(media).matches),[hidden,setHidden]=useState(()=>document.hidden);
 useEffect(()=>{
   const mq=window.matchMedia(media),motion=()=>setReduce(mq.matches),visibility=()=>setHidden(document.hidden);
   mq.addEventListener("change",motion);document.addEventListener("visibilitychange",visibility);
   return()=>{mq.removeEventListener("change",motion);document.removeEventListener("visibilitychange",visibility)};
 },[]);
 useEffect(()=>{try{localStorage.removeItem("smartslot-live-effects")}catch{}},[]);
 const enabled=!reduce&&!hidden;
 useLayoutEffect(()=>{document.documentElement.dataset.liveEffects=enabled?"on":"off";return()=>{delete document.documentElement.dataset.liveEffects}},[enabled]);
 return <EffectsContext.Provider value={{enabled}}>{children}</EffectsContext.Provider>
}
const tiltSelector=".business-tile,.service-tile,.admin-category,.category-gallery .category-chip";
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function LiveBackdrop(){
 const {enabled}=useContext(EffectsContext),layer=useRef(null),spot=useRef(null),parallax=useRef(null);
 useEffect(()=>{
   const mq=window.matchMedia("(hover: hover) and (pointer: fine)");
   if(!enabled||!layer.current||!mq.matches)return;
   let frame=0,point=null,active=null;
   const clear=()=>{if(active){active.classList.remove("liquid-tilting");for(const prop of ["--tilt-x","--tilt-y","--reflect-x","--reflect-y"])active.style.removeProperty(prop);active=null}};
   const paint=()=>{
     frame=0;if(!point)return;const {x,y,target}=point;
     const w=window.innerWidth||1,h=window.innerHeight||1;
     if(spot.current){spot.current.style.transform="translate3d("+x+"px,"+y+"px,0)";spot.current.style.opacity="1"}
     if(parallax.current)parallax.current.style.transform="translate3d("+((x/w-.5)*32)+"px,"+((y/h-.5)*24)+"px,0)";
     const candidate=target instanceof Element?target.closest(tiltSelector):null;
     const next=candidate?.isConnected&&!candidate.matches(":disabled")&&!candidate.contains(document.activeElement)?candidate:null;
     if(next!==active){clear();active=next}
     if(active){const box=active.getBoundingClientRect(),u=clamp((x-box.left)/Math.max(1,box.width),0,1),v=clamp((y-box.top)/Math.max(1,box.height),0,1);
       active.style.setProperty("--tilt-x",((.5-v)*5).toFixed(2)+"deg");active.style.setProperty("--tilt-y",((u-.5)*6).toFixed(2)+"deg");
       active.style.setProperty("--reflect-x",(u*100).toFixed(1)+"%");active.style.setProperty("--reflect-y",(v*100).toFixed(1)+"%");active.classList.add("liquid-tilting");
     }
   };
   const move=e=>{if(e.pointerType!=="mouse"&&e.pointerType!=="pen")return;point={x:e.clientX,y:e.clientY,target:e.target};if(!frame)frame=requestAnimationFrame(paint)};
   const reset=()=>{if(frame)cancelAnimationFrame(frame);frame=0;point=null;clear();if(spot.current)spot.current.style.opacity="0";if(parallax.current)parallax.current.style.transform=""};
   const leave=e=>{if(!e.relatedTarget)reset()};
   // One delegated listener; no React re-render or continuous JavaScript loop.
   window.addEventListener("pointermove",move,{passive:true});document.addEventListener("pointerout",leave);window.addEventListener("blur",reset);window.addEventListener("scroll",reset,{passive:true,capture:true});document.addEventListener("focusin",clear);mq.addEventListener("change",reset);
   return()=>{window.removeEventListener("pointermove",move);document.removeEventListener("pointerout",leave);window.removeEventListener("blur",reset);window.removeEventListener("scroll",reset,true);document.removeEventListener("focusin",clear);mq.removeEventListener("change",reset);reset()};
 },[enabled]);
 return <div ref={layer} className="liquid-backdrop" aria-hidden="true"><div ref={parallax} className="liquid-parallax"><i className="liquid-orb orb-one"/><i className="liquid-orb orb-two"/><i className="liquid-orb orb-three"/><div className="liquid-ribbon"/></div><div ref={spot} className="cursor-aura"/></div>
}
