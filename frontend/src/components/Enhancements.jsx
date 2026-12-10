import {useEffect,useState,useRef} from "react";
import {Link} from "react-router-dom";
import {Heart,Download} from "lucide-react";
import api,{errMsg} from "../api";
import {toast} from "../uiFeedback";

export const dateKey=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
export const shiftDay=(day,n)=>{const d=new Date(day+"T12:00:00");d.setDate(d.getDate()+n);return dateKey(d)};
export function useFavourites(user){
 const [rows,setRows]=useState([]),[error,setError]=useState(""),[pending,setPending]=useState([]),[ready,setReady]=useState(false);
 const generation=useRef(0),locks=useRef(new Set());
 useEffect(()=>{
   const g=++generation.current;
   setRows([]);setError("");setPending([]);setReady(false);locks.current.clear();
   if(user?.role==="customer")api.get("/favourites").then(r=>{if(generation.current===g)setRows(r.data)}).catch(e=>{if(generation.current===g)setError(errMsg(e))}).finally(()=>{if(generation.current===g)setReady(true)});
   return()=>{generation.current++};
 },[user?.id,user?.role]);
 const toggle=async(b)=>{
   if(!ready||locks.current.has(b.id))return;
   const g=generation.current;
   locks.current.add(b.id);setPending(v=>[...v,b.id]);setError("");
   try{
     const saved=rows.some(x=>x.id===b.id);
     if(saved)await api.delete("/favourites/"+b.id);else await api.put("/favourites/"+b.id);
     if(generation.current===g)setRows(v=>saved?v.filter(x=>x.id!==b.id):[...v,{id:b.id,name:b.name,city:b.city,category:b.category,active:true}]);
   }catch(e){if(generation.current===g)setError(errMsg(e))}
   finally{if(generation.current===g){locks.current.delete(b.id);setPending(v=>v.filter(x=>x!==b.id))}}
 };
 return {rows,error,toggle,ready,pending};
}
export function FavouriteButton({business:b,favourites:f}){
 const saved=f.rows.some(x=>x.id===b.id);
 return <button type="button" className="btn-ghost" aria-pressed={saved} aria-label={(saved?"Remove ":"Save ")+b.name} disabled={!f.ready||f.pending.includes(b.id)} onClick={()=>f.toggle(b)}><Heart size={16} fill={saved?"currentColor":"none"}/>{saved?"Saved":"Save"}</button>;
}
export function SavedBusinesses({favourites:f}){
 return <section className="card space-y-2"><h2 className="section-title">Saved businesses</h2>{f.error&&<p role="alert">{f.error}</p>}{!f.ready?<p>Loading saved businesses…</p>:!f.rows.length?<p className="text-sm text-slate-500">Save a business to find it here next time.</p>:f.rows.map(b=><div key={b.id} className="flex items-center justify-between gap-3 border-t pt-2"><div>{b.active?<Link className="font-semibold" to={"/business/"+b.id}>{b.name}</Link>:<strong>{b.name} (unavailable)</strong>}<p className="text-xs text-slate-500">{b.category} · {b.city}</p></div><FavouriteButton business={b} favourites={f}/></div>)}</section>;
}
export function Reports({role}){
 const today=dateKey(new Date()),[from,setFrom]=useState(shiftDay(today,-30)),[to,setTo]=useState(today),[status,setStatus]=useState("all"),[data,setData]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const valid=from&&to&&from<=to&&(new Date(to)-new Date(from))/86400000<=365;
 const params={from,to,status};
 useEffect(()=>{let active=true;setData(null);setError("");if(valid)api.get("/reports/summary",{params:{from,to,status}}).then(r=>{if(active)setData(r.data)}).catch(e=>{if(active)setError(errMsg(e))});return()=>{active=false}},[from,to,status,valid]);
 const download=async()=>{setBusy(true);setError("");try{const r=await api.get("/reports/bookings.csv",{params,responseType:"blob"});const url=URL.createObjectURL(r.data);const a=document.createElement("a");a.href=url;a.download="smartslot-bookings.csv";a.click();toast("Booking report downloaded.");setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setError(errMsg(e))}finally{setBusy(false)}};
 return <section className="report-stack"><div className="card space-y-3"><div className="flex flex-wrap justify-between gap-2"><h2 className="section-title">{role==="customer"?"Booking history export":"Booking reports"}</h2><button className="btn" disabled={!valid||busy} onClick={download}><Download size={16}/>{busy?"Downloading…":"Download CSV"}</button></div><p className="text-sm text-slate-500">Choose scheduled start dates and status. Booking values are not payment or revenue records.</p><div className="grid gap-2 sm:grid-cols-3"><label>From<input className="input" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input className="input" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><label>Status<select className="input" value={status} onChange={e=>setStatus(e.target.value)}>{["all","confirmed","pending","quoted","completed","cancelled","rejected","expired","no_show"].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></label></div>{!valid&&<p>Choose a valid range of up to 366 days.</p>}{error&&<p role="alert">{error}</p>}</div>{data&&<><div className="grid gap-2 sm:grid-cols-3">{[["Total bookings",data.total],["Completed",data.counts.completed],["Completed booking value","₹"+data.completed_value.toLocaleString("en-IN")]].map(([k,v])=><div key={k} className="card"><p className="text-sm text-slate-500">{k}</p><strong className="text-2xl">{v}</strong></div>)}</div><div className="card overflow-x-auto"><h3 className="font-semibold mb-2">{role==="admin"?"By category":"By service"}</h3><table className="w-full text-sm"><thead><tr>{["Name","Bookings","Completed","Completed value"].map(s=><th key={s} className="text-left p-2">{s}</th>)}</tr></thead><tbody>{data.groups.map(g=><tr key={g.name} className="border-t"><td className="p-2">{g.name}</td><td className="p-2">{g.bookings}</td><td className="p-2">{g.completed}</td><td className="p-2">₹{g.completed_value.toLocaleString("en-IN")}</td></tr>)}</tbody></table>{!data.groups.length&&<p>No bookings in this range.</p>}</div></>}</section>;
}
