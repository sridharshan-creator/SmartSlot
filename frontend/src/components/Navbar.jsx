import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { CalendarCheck, UserRound, House, LayoutDashboard, LogOut, LogIn, UserPlus, CalendarDays, Clock, PanelLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "../AuthContext";

function Navigation({items,mobile=false,sidebar=false}){
 const location=useLocation(),ref=useRef(null);
 const active=items.findIndex(({to})=>to==="/"?location.pathname==="/"||location.pathname.startsWith("/business/"):location.pathname===to||location.pathname.startsWith(to+"/"));
 useLayoutEffect(()=>{
   const el=ref.current;if(!el)return;
   const measure=()=>{
     const link=el.querySelector('[data-selected="true"]');
     if(!link||!el.clientWidth){el.style.setProperty("--bubble-opacity","0");return;}
     el.style.setProperty("--bubble-x",link.offsetLeft+"px");
     el.style.setProperty("--bubble-y",link.offsetTop+"px");
     el.style.setProperty("--bubble-height",link.offsetHeight+"px");
     el.style.setProperty("--bubble-width",link.offsetWidth+"px");
     el.style.setProperty("--bubble-opacity","1");
   };
   measure();
   const observer=new ResizeObserver(measure);observer.observe(el);Array.from(el.querySelectorAll("a")).forEach(a=>observer.observe(a));
   return()=>observer.disconnect();
 },[active,items.length]);
 return <nav ref={ref} className={sidebar?"workspace-nav local-nav":mobile?"mobile-nav local-nav":"nav-group desktop-nav local-nav"} aria-label={mobile?"Mobile navigation":"Main navigation"}>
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
 const {user,logout}=useAuth(),nav=useNavigate(),location=useLocation();
 const [collapsed,setCollapsed]=useState(false);
 const title=location.pathname.startsWith("/business/")?"Service details":({"/":"Discover","/provider":"Provider dashboard","/admin":"Admin dashboard","/my-bookings":"My bookings","/profile":"My profile","/login":"Log in","/register":"Create account"})[location.pathname]||"SmartSlot";
 const home={customer:"/my-bookings",provider:"/provider",admin:"/admin"}[user?.role];
 const items=[{to:"/",label:"Home",Icon:House},...(user?[{to:home,label:user.role==="customer"?"Bookings":"Dashboard",Icon:user.role==="customer"?CalendarDays:LayoutDashboard},{to:"/profile",label:"Profile",Icon:UserRound}]:[{to:"/login",label:"Log in",Icon:LogIn},{to:"/register",label:"Sign up",Icon:UserPlus}])];
 return <>
 <aside className={`workspace-sidebar ${collapsed?"is-collapsed":""}`}>
 <div className="workspace-sidebar-top"><Link to="/" className="workspace-brand" title="SmartSlot"><span className="brand-mark"><CalendarCheck size={20}/></span><strong>SmartSlot</strong></Link><button type="button" className="workspace-icon" title={collapsed?"Expand sidebar":"Collapse sidebar"} aria-label={collapsed?"Expand sidebar":"Collapse sidebar"} aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}><PanelLeft size={17}/></button></div>
 <div className="workspace-nav-label">Workspace</div><Navigation items={items} sidebar/>
 <div className="workspace-sidebar-footer">{user?<><Link to="/profile" className="workspace-person" title={user.name}><span className="header-avatar"><UserRound size={18}/></span><span className="header-user-copy"><strong>{user.name}</strong><span className="header-status"><span className={user.is_active===false?"status-dot inactive":"status-dot"}/>{user.is_active===false?"Inactive":"Active"}</span></span></Link><span className="workspace-role">{user.role}</span></>:<span className="workspace-role">Appointment booking</span>}</div>
 </aside>
 <header className="workspace-toolbar"><div className="workspace-toolbar-title"><button type="button" className="workspace-icon" aria-label="Back" title="Back" onClick={()=>nav(-1)}><ChevronLeft size={19}/></button><span className="workspace-divider"/><strong>{title}</strong></div><div className="workspace-toolbar-actions"><LiveClock/>{user&&<button className="btn-ghost header-logout" onClick={()=>{logout();nav("/")}}><LogOut size={16}/> Log out</button>}</div></header>
 <header className="app-header"><div className={`header-inner ${user?"signed-in":""}`}>
  <Link to="/" className="header-brand flex items-center gap-2.5 font-bold text-lg tracking-tight"><span className="brand-mark"><CalendarCheck size={20}/></span>SmartSlot</Link>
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
