import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { CalendarCheck, UserRound, House, LayoutDashboard, LogOut, LogIn, UserPlus, CalendarDays, Clock } from "lucide-react";
import { useAuth } from "../AuthContext";
import {ThemeToggle} from "./UIFeedback";
import {EffectsToggle} from "./LiveEffects";

function Navigation({items,mobile=false}){
 const location=useLocation(),ref=useRef(null);
 const active=items.findIndex(({to})=>to==="/"?location.pathname==="/"||location.pathname.startsWith("/business/"):location.pathname===to||location.pathname.startsWith(to+"/"));
 useLayoutEffect(()=>{
   const el=ref.current;if(!el)return;
   const measure=()=>{
     const link=el.querySelector('[data-selected="true"]');
     if(!link||!el.clientWidth){el.style.setProperty("--bubble-opacity","0");return;}
     el.style.setProperty("--bubble-x",link.offsetLeft+"px");
     el.style.setProperty("--bubble-width",link.offsetWidth+"px");
     el.style.setProperty("--bubble-opacity","1");
   };
   measure();
   const observer=new ResizeObserver(measure);observer.observe(el);Array.from(el.querySelectorAll("a")).forEach(a=>observer.observe(a));
   return()=>observer.disconnect();
 },[active,items.length]);
 return <nav ref={ref} className={mobile?"mobile-nav local-nav":"nav-group desktop-nav local-nav"} aria-label={mobile?"Mobile navigation":"Main navigation"}>
   <span aria-hidden="true" className="local-nav-bubble"/>
   {items.map(({to,label,Icon},i)=><NavLink key={to} to={to} end={to==="/"} className="nav-pill" data-selected={i===active} aria-current={i===active?"page":undefined}><Icon size={18} strokeWidth={1.8}/><span>{label}</span></NavLink>)}
 </nav>;
}
function LiveClock(){
 const [now,setNow]=useState(()=>new Date());
 useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(timer)},[]);
 return <span className="header-clock" title="Local device time"><Clock size={14}/><time dateTime={now.toISOString()}>{now.toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true})}</time></span>;
}
export default function Navbar(){
 const {user,logout}=useAuth(),nav=useNavigate();
 const headerRef=useRef(null);
 useLayoutEffect(()=>{const el=headerRef.current;if(!el)return;const update=()=>{document.documentElement.style.setProperty("--header-height",Math.ceil(el.getBoundingClientRect().height)+"px")};update();const observer=new ResizeObserver(update);observer.observe(el);return()=>observer.disconnect()},[]);
 const home={customer:"/my-bookings",provider:"/provider",admin:"/admin"}[user?.role];
 const items=[{to:"/",label:"Home",Icon:House},...(user?[{to:home,label:user.role==="customer"?"Bookings":"Dashboard",Icon:user.role==="customer"?CalendarDays:LayoutDashboard},{to:"/profile",label:"Profile",Icon:UserRound}]:[{to:"/login",label:"Log in",Icon:LogIn},{to:"/register",label:"Sign up",Icon:UserPlus}])];
 return <>
 <header ref={headerRef} className="app-header floating-toolbar"><div className={`header-inner ${user?"signed-in":""}`}>
  <div className="header-brand-group"><Link to="/" className="header-brand flex items-center gap-2.5 font-bold text-lg tracking-tight"><span className="brand-mark"><CalendarCheck size={20}/></span>SmartSlot</Link><div className="header-appearance"><ThemeToggle/><EffectsToggle/></div></div>
  <Navigation items={items}/>
  {user?<div className="header-account">
   <Link to="/profile" className="header-identity" title={user.name}><span className="header-avatar"><UserRound size={17}/></span><span className="header-user-copy"><strong>{user.name}</strong><span className="header-status"><span className={user.is_active===false?"status-dot inactive":"status-dot"}/>{user.is_active===false?"Inactive":"Active"}</span></span></Link>
   <LiveClock/>
   <button className="btn-ghost header-logout" aria-label="Log out" onClick={()=>{logout();nav("/")}}><LogOut size={16}/><span>Log out</span></button>
  </div>:<span className="header-guest text-xs font-medium text-slate-500 hidden sm:inline">Appointment booking</span>}
 </div></header>
 <Navigation items={items} mobile/>
 </>;
}
