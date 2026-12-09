import {useState,useEffect,useRef} from "react";
import {Link} from "react-router-dom";
import {UserRound,Lock,MapPin} from "lucide-react";
import api,{errMsg} from "../api";
import {useAuth} from "../AuthContext";
import {Notifications} from "../components/Scheduling";

export default function MyProfile(){
 const {user,updateUser,logout}=useAuth();
 const [f,setF]=useState(()=>({...user,current_password:""})),[activity,setActivity]=useState(null),[refreshing,setRefreshing]=useState(true),[activityLoading,setActivityLoading]=useState(user.role==="customer"),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [pw,setPw]=useState({current_password:"",new_password:"",confirm:""}),[pwError,setPwError]=useState(""),[pwBusy,setPwBusy]=useState(false);
 const edited=useRef(false);
 useEffect(()=>{
   let active=true;const controller=new AbortController();
   api.get("/auth/me",{signal:controller.signal}).then(r=>{if(active){if(!edited.current)setF({...r.data.user,current_password:""});updateUser(r.data.user);}}).catch(e=>{if(active)setError(errMsg(e))}).finally(()=>{if(active)setRefreshing(false)});
   if(user.role==="customer")api.get("/auth/me/activity",{signal:controller.signal}).then(r=>{if(active)setActivity(r.data)}).catch(e=>{if(active)setError(errMsg(e))}).finally(()=>{if(active)setActivityLoading(false)});
   return()=>{active=false;controller.abort()};
 },[user.id,user.role]);
 const set=k=>e=>{edited.current=true;setF(prev=>({...prev,[k]:e.target.value}))};
 const save=async e=>{
   e.preventDefault();setError("");setMessage("");setBusy(true);
   try{
     const {name,email,phone,city,address,current_password,preferred_latitude,preferred_longitude}=f;
     const {data}=await api.put("/auth/me",{name,email,phone,city,address,current_password,...(user.role==="customer"?{preferred_latitude,preferred_longitude}:{})});
     updateUser(data.user);setF({...data.user,current_password:""});setMessage("Profile updated.");
   }catch(e){setError(errMsg(e))}finally{setBusy(false)}
 };
 const locate=()=>{
   if(!navigator.geolocation){setError("Location is not supported");return}
   navigator.geolocation.getCurrentPosition(p=>{edited.current=true;setF(prev=>({...prev,preferred_latitude:p.coords.latitude,preferred_longitude:p.coords.longitude}));setMessage("Location selected. Save to store it.");},()=>setError("Could not access location"),{timeout:15000});
 };
 const changePassword=async e=>{
   e.preventDefault();setPwError("");
   if(pw.new_password!==pw.confirm){setPwError("Passwords do not match");return}
   setPwBusy(true);
   try{await api.post("/auth/me/password",{current_password:pw.current_password,new_password:pw.new_password});setPw({current_password:"",new_password:"",confirm:""});alert("Password changed. Sign in again with your new password.");logout();}
   catch(e){setPwError(errMsg(e))}finally{setPwBusy(false)}
 };
 return <div className="customer-page customer-stack profile-page"><div className="workspace-heading"><span className="eyebrow">Account / Settings</span><h1 className="page-title">My profile</h1></div>
   <div className="discovery-panel flex items-center gap-4"><div className="rounded-full bg-indigo-100 p-4 text-indigo-700"><UserRound size={32}/></div><div><h2 className="text-2xl font-bold">{user.name}</h2><p className="capitalize text-slate-500">{user.role} · Account #{user.id}</p><p className="text-sm text-slate-500">Member since {user.created_at?.slice(0,10)||"—"} · {user.is_active===false?"Inactive":"Active"}</p></div></div>
   <Notifications/>
   <div className="profile-grid grid gap-4 md:grid-cols-2">
   <form className="card space-y-3 profile-form" onSubmit={save}>
     <h2 className="section-title">Personal information</h2>
     {[["name","Full name","text",80],["email","Email","email",120],["phone","Phone","tel",30],["city","City","text",80]].map(([k,label,type,max])=><label key={k} className="block text-sm">{label}<input className="input" type={type} maxLength={max} required={k==="name"||k==="email"} value={f[k]??""} onChange={set(k)}/></label>)}
     <label className="block text-sm">Address (optional)<textarea className="input" maxLength={300} value={f.address||""} onChange={set("address")}/></label>
     {(f.email||"").trim().toLowerCase()!==user.email&&<label className="block text-sm">Current password to change email<input className="input" type="password" autoComplete="current-password" required value={f.current_password} onChange={set("current_password")}/></label>}
     {user.role==="customer"&&<div className="space-y-2 border-t pt-2"><h3 className="font-medium">Preferred discovery location (optional)</h3><p className="text-xs text-slate-500">Only saved when you choose Save profile. Use it on the home page to find services within 25 km.</p><button type="button" className="btn-ghost" onClick={locate}><MapPin size={16}/> Set current location</button>{f.preferred_latitude!=null&&<p className="text-sm">Location selected <button type="button" className="btn-ghost" onClick={()=>{edited.current=true;setF(prev=>({...prev,preferred_latitude:null,preferred_longitude:null}))}}>Clear</button></p>}</div>}
     {error&&<p className="text-red-600 text-sm">{error}</p>}{message&&<p className="text-green-700 text-sm">{message}</p>}
     <button className="btn" disabled={busy||refreshing}>{refreshing?"Refreshing profile…":busy?"Saving…":"Save profile"}</button>
   </form>
   <form className="card space-y-3 profile-form" onSubmit={changePassword}>
     <h2 className="section-title flex gap-2 items-center"><Lock size={18}/> Change password</h2>
     {[["current_password","Current password"],["new_password","New password"],["confirm","Confirm new password"]].map(([k,label])=><label key={k} className="block text-sm">{label}<input type="password" autoComplete={k==="current_password"?"current-password":"new-password"} className="input" required minLength={k==="current_password"?1:8} maxLength={128} value={pw[k]} onChange={e=>setPw(prev=>({...prev,[k]:e.target.value}))}/></label>)}
     <p className="text-xs text-slate-500">Minimum 8 characters. Your existing password is never displayed.</p>
     {pwError&&<p className="text-sm text-red-600">{pwError}</p>}
     <button className="btn" disabled={pwBusy}>Change password</button>
     {user.role!=="customer"&&<p className="pt-3 border-t text-sm"><Link className="text-indigo-600 underline" to={user.role==="provider"?"/provider":"/admin"}>Go to dashboard</Link>{user.role==="provider"?" to manage your business profile and services.":""}</p>}
   </form>
   </div>
   {user.role==="customer"&&activityLoading&&<section className="space-y-3" role="status" aria-label="Loading activity"><h2 className="section-title">My activity</h2><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[0,1,2,3].map(i=><div className="card space-y-2" key={i}><div className="skeleton h-4 w-2/3"/><div className="skeleton h-7 w-1/3"/></div>)}</div></section>}
   {user.role==="customer"&&activity&&<section className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold text-lg">My activity</h2><Link className="btn-ghost" to="/my-bookings">View booking history</Link></div>
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Total bookings",activity.total],...Object.entries(activity.counts),["Reviews",activity.reviews.length]].map(([k,v])=><div className="card" key={k}><p className="capitalize text-sm text-slate-500">{k.replace("_"," ")}</p><b className="text-2xl">{v}</b></div>)}</div>
   <h2 className="font-semibold">My submitted reviews</h2>{activity.reviews.map(r=><div className="card" key={r.id}><b>{r.business_name} · {r.service_name}</b><p className="text-amber-700">{r.rating}/5 stars</p><p>{r.comment}</p><p className="text-xs text-slate-500">{r.created_at?.slice(0,10)}</p></div>)}{!activity.reviews.length&&<p className="text-slate-500">No reviews submitted yet.</p>}</section>}
 </div>
}
