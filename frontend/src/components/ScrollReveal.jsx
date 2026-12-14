import {useEffect} from "react";

// Shared by every route. Scroll effects never hide content, modify layout,
// remount React components, or replace Framer Motion's transform property.
const PRIMARY=[
 ".card",".discovery-panel",".editorial-hero",".workspace-heading",
 ".workspace-section-heading",".discovery-filter-heading",".directory-heading",
 ".booking-progress",".category-gallery .category-chip",".provider-metric",
 ".admin-metric",".auth-intro",".booking-slot-grid",".report-stack > .grid > div",
 ".step-heading"
].join(",");
const SECONDARY=[
 ".booking-title-layout",".booking-key-content",".booking-actions",
 ".key-detail",".rules-key-facts > div",".timeline-item",".attention-row",
 ".calendar-event",".section-title",".provider-form fieldset",
 ".auth-card > .nav-group",".review-disclosure > summary",
 ".rules-disclosure > summary",".calendar-toolbar",".notification-panel > div",
 "[data-scroll-reveal]"
].join(",");
const TARGETS=PRIMARY+","+SECONDARY;
const EXCLUDE=".app-sheet-overlay,.app-sheet,.smart-confirm,.smart-toast,.smart-loading,.skeleton,[data-no-scroll-reveal]";
const MEDIA="(prefers-reduced-motion: reduce)";
const canAnimate=()=>typeof IntersectionObserver!=="undefined"&&typeof Element.prototype.animate==="function";

export function useScrollReveal(routeRef,routeKey,loading){
 useEffect(()=>{
   const root=routeRef.current;
   if(!root||loading||!canAnimate())return;
   const preference=window.matchMedia(MEDIA);
   let stop=()=>{};
   const setup=()=>{
     stop();stop=()=>{};
     if(preference.matches)return;
     const records=new Map();
     let frame=0,disposed=false;
     const visibleAtStart=el=>{
       const r=el.getBoundingClientRect();
       return r.bottom>0&&r.top<window.innerHeight&&r.right>0&&r.left<window.innerWidth;
     };
     const cancel=record=>{
       if(!record.animation)return;
       const a=record.animation;record.animation=null;a.onfinish=null;a.oncancel=null;a.cancel();
     };
     const play=(el,record,entry)=>{
       if(document.hidden||el.contains(document.activeElement)||el.matches(":active")||!el.isConnected)return;
       cancel(record);
       // Reveal from the edge being approached, so scrolling up feels as
       // intentional as scrolling down. Individual translate leaves hover
       // perspective and Framer Motion's transform untouched.
       const top=entry.rootBounds?.top??0,bottom=entry.rootBounds?.bottom??window.innerHeight;
       const direction=entry.boundingClientRect.top<=top+32?-1:entry.boundingClientRect.bottom>=bottom-32?1:entry.boundingClientRect.top<(top+bottom)/2?-1:1;
       const fromOpacity=0.76, offset=direction*12;
       const animatePosition=!el.matches(":hover")&&!el.classList.contains("liquid-tilting");
       const keyframes=animatePosition?[{opacity:fromOpacity,translate:"0 "+offset+"px"},{opacity:1,translate:"0 0px"}]:[{opacity:fromOpacity},{opacity:1}];
       const a=el.animate(keyframes,{duration:900,easing:"cubic-bezier(.22,.75,.18,1)",fill:"none"});
       record.animation=a;
       a.onfinish=()=>{if(record.animation===a)record.animation=null};
       a.oncancel=()=>{if(record.animation===a)record.animation=null};
     };
     // Separate entry and exit boundaries provide hysteresis. A small
     // movement near the viewport edge must not restart the animation.
     const enter=new IntersectionObserver(entries=>{
       for(const entry of entries){
         const record=records.get(entry.target);
         if(!record||!entry.isIntersecting||!record.armed)continue;
         const height=entry.boundingClientRect.height;
         if(entry.intersectionRect.height<Math.min(18,height*.12))continue;
         record.armed=false;
         play(entry.target,record,entry);
       }
     },{root:null,rootMargin:"-12px 0px -12px 0px",threshold:[0,.04,.12,.3]});
     const leave=new IntersectionObserver(entries=>{
       for(const entry of entries){
         const record=records.get(entry.target);
         if(record&&!entry.isIntersecting){
           // A short, in-flight reveal can temporarily change the visible
           // rectangle in a nested scrollport. Wait for it to settle.
           if(!record.animation)record.armed=true;
           else {
             const a=record.animation;
             a.finished.then(()=>{
               if(!disposed&&records.get(entry.target)===record&&!record.near)record.armed=true;
             }).catch(()=>{});
           }
         }
         if(record)record.near=entry.isIntersecting;
       }
     },{root:null,rootMargin:"44px 0px 44px 0px",threshold:0});
     function remove(el,record){
       enter.unobserve(el);leave.unobserve(el);cancel(record);records.delete(el);
     }
     function scan(){
       frame=0;if(disposed)return;
       const candidates=Array.from(root.querySelectorAll(TARGETS)).filter(el=>{
         if(el.closest(EXCLUDE)||el.matches(".service-picker,.provider-tabs,.app-header,.mobile-nav"))return false;
         if(!el.getClientRects().length)return false;
         const style=getComputedStyle(el);
         return style.position!=="fixed"&&style.position!=="sticky"&&style.visibility!=="hidden";
       });
       const set=new Set(candidates),hasChild=new Set();
       // Identify nested candidates without querying the same descendants
       // repeatedly. Let short cards animate as a single piece; long
       // sections reveal their individual groups instead.
       for(const el of candidates){
         for(let p=el.parentElement;p&&p!==root;p=p.parentElement)if(set.has(p)){hasChild.add(p);break}
       }
       const selected=new Set(),maxPanel=Math.max(500,window.innerHeight*.82);
       for(const el of candidates){
         let covered=false;
         for(let p=el.parentElement;p&&p!==root;p=p.parentElement)if(selected.has(p)){covered=true;break}
         if(covered)continue;
         if(hasChild.has(el)&&el.offsetHeight>maxPanel)continue;
         selected.add(el);
       }
       for(const [el,record] of records)if(!selected.has(el)||!root.contains(el))remove(el,record);
       for(const el of selected)if(!records.has(el)){
         const record={armed:!visibleAtStart(el),near:true,animation:null};
         records.set(el,record);enter.observe(el);leave.observe(el);
       }
     }
     const schedule=()=>{if(!frame&&!disposed)frame=requestAnimationFrame(scan)};
     const mutations=new MutationObserver(schedule);
     mutations.observe(root,{childList:true,subtree:true});
     const settle=e=>{
       if(!(e.target instanceof Element))return;
       for(let el=e.target;el&&el!==root;el=el.parentElement){
         const record=records.get(el);if(record)cancel(record);
       }
     };
     const visibility=()=>{if(document.hidden){for(const record of records.values())cancel(record)}else schedule()};
     root.addEventListener("focusin",settle);
     root.addEventListener("pointerdown",settle,{passive:true});
     window.addEventListener("resize",schedule,{passive:true});
     document.addEventListener("visibilitychange",visibility);
     scan();
     stop=()=>{
       disposed=true;if(frame)cancelAnimationFrame(frame);
       mutations.disconnect();enter.disconnect();leave.disconnect();
       root.removeEventListener("focusin",settle);root.removeEventListener("pointerdown",settle);
       window.removeEventListener("resize",schedule);document.removeEventListener("visibilitychange",visibility);
       for(const record of records.values())cancel(record);records.clear();
     };
   };
   setup();preference.addEventListener("change",setup);
   return()=>{preference.removeEventListener("change",setup);stop()};
 },[routeRef,routeKey,loading]);
}
