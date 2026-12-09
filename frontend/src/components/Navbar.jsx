import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { CalendarCheck, UserRound, House, LayoutDashboard, LogOut, LogIn, UserPlus, CalendarDays } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useAuth } from "../AuthContext";

function Navigation({items,id}){
 const location=useLocation(),reduce=useReducedMotion();
 return items.map(({to,label,Icon})=>{
  const active=to==="/"?location.pathname==="/":location.pathname===to||location.pathname.startsWith(to+"/");
  return <NavLink key={to} to={to} end={to==="/"} className="nav-pill" aria-current={active?"page":undefined}>
    {active&&<motion.span className="nav-indicator" layoutId={id} transition={reduce?{duration:0}:{type:"spring",stiffness:430,damping:36,mass:.8}}/>}
    <Icon size={18} strokeWidth={1.8}/><span>{label}</span>
  </NavLink>;
 });
}
export default function Navbar(){
 const {user,logout}=useAuth(),nav=useNavigate();
 const home={customer:"/my-bookings",provider:"/provider",admin:"/admin"}[user?.role];
 const items=[{to:"/",label:"Home",Icon:House},...(user?[{to:home,label:user.role==="customer"?"Bookings":"Dashboard",Icon:user.role==="customer"?CalendarDays:LayoutDashboard},{to:"/profile",label:"Profile",Icon:UserRound}]:[{to:"/login",label:"Log in",Icon:LogIn},{to:"/register",label:"Sign up",Icon:UserPlus}])];
 return <>
 <header className="app-header"><div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
  <Link to="/" className="flex items-center gap-2.5 font-bold text-lg tracking-tight"><span className="brand-mark"><CalendarCheck size={20}/></span>SmartSlot</Link>
  <nav className="nav-group desktop-nav" aria-label="Main navigation"><Navigation items={items} id="desktop-selection"/></nav>
  {user?<button className="btn-ghost" onClick={()=>{logout();nav("/")}}><LogOut size={16}/><span>Log out</span></button>:<span className="text-xs font-medium text-slate-500 hidden sm:inline">Appointment booking</span>}
 </div></header>
 <nav className="mobile-nav" aria-label="Mobile navigation"><Navigation items={items} id="mobile-selection"/></nav>
 </>;
}
