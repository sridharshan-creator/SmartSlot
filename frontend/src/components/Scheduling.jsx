import {confirmAction} from "../uiFeedback";
import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import api, { errMsg } from "../api";
import {Detail,dateTimeLabel} from "./BookingDetails";
export function Notifications(){
  const [rows,setRows]=useState([]),[open,setOpen]=useState(false),[error,setError]=useState(""),[filter,setFilter]=useState("all"),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const load=()=>api.get("/notifications").then(r=>{setRows(r.data);setError("")}).catch(e=>setError(errMsg(e))).finally(()=>setLoading(false));
  useEffect(()=>{load();const t=setInterval(load,10000);return()=>clearInterval(t)},[]);
  const unread=rows.filter(n=>!n.read).length;
  const visible=filter==="unread"?rows.filter(n=>!n.read):rows;
  const mark=async()=>{setBusy(true);try{await api.post("/notifications/read");await load()}catch(e){setError(errMsg(e))}finally{setBusy(false)}};
  return <div className="notification-section">
    <button type="button" className="btn-ghost" aria-expanded={open} onClick={()=>setOpen(!open)}><Bell size={16}/> Notifications {unread>0&&<span className="rounded-full bg-indigo-100 px-2 text-xs text-indigo-800">{unread}</span>}</button>
    {open&&<section className="card notification-panel space-y-3" aria-label="Notification centre">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="section-title">Notifications</h2><button type="button" className="btn-ghost" disabled={busy||!unread} onClick={mark}><CheckCheck size={16}/> Mark all read</button></div>
      <div className="flex gap-2">{[["all","All"],["unread","Unread"]].map(([k,label])=><button key={k} type="button" className="category-chip" aria-pressed={filter===k} onClick={()=>setFilter(k)}>{label}</button>)}</div>
      {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
      {loading?<p className="text-sm text-slate-500">Loading notifications…</p>:!visible.length?<p className="text-sm text-slate-500">{filter==="unread"?"You're all caught up.":"No notifications yet."}</p>:<div className="max-h-96 overflow-auto">{visible.map(n=><article key={n.id} className="border-b border-slate-200 py-3 last:border-0"><div className="flex items-start gap-2">{!n.read&&<span aria-label="Unread" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-600"/>}<div><p className={n.read?"text-sm text-slate-600":"text-sm font-medium"}>{n.message}</p><time className="text-xs text-slate-500" dateTime={n.created_at}>{new Date(n.created_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"})}</time></div></div></article>)}</div>}
    </section>}
  </div>;
}
export function Closures(){
  const [rows,setRows]=useState([]),[services,setServices]=useState([]),[error,setError]=useState("");
  const [f,setF]=useState({emergency:false,start:"",end:"",reason:"",service_id:""});
  const load=()=>Promise.all([api.get("/provider/closures"),api.get("/provider/services")]).then(([a,b])=>{setRows(a.data);setServices(b.data)}).catch(e=>setError(errMsg(e)));
  useEffect(()=>{load()},[]);
  const set=k=>e=>setF({...f,[k]:e.target.value});
  const save=async e=>{e.preventDefault();setError("");try{
    const d={...f,service_id:f.service_id?Number(f.service_id):null};
    const r=await api.post("/provider/closures",{...d,preview:true});
    if(!(await confirmAction("Close availability and release "+r.data.affected.length+" upcoming appointments? Customers will be notified and eligible bookings will receive replacement options.",{title:"Confirm closure",confirmLabel:"Close availability"})))return;
    await api.post("/provider/closures",{...d,confirm_cancel:true});await load();
  }catch(e){setError(errMsg(e))}};
  return <div className="space-y-3"><form className="card space-y-2" onSubmit={save}>
    <h2 className="font-semibold">Planned leave / emergency closure</h2>
    <p className="text-sm text-slate-500">SmartSlot notifies affected customers and lets them choose another available appointment. You do not need to reschedule each customer manually.</p>
    <label><input type="checkbox" checked={f.emergency} onChange={e=>setF({...f,emergency:e.target.checked})}/> Emergency (close now)</label>
    <select className="input" value={f.service_id} onChange={set("service_id")}><option value="">Entire business</option>{services.filter(s=>s.active).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
    {!f.emergency&&<label className="block">Start (24 hours notice)<input className="input" type="datetime-local" required value={f.start} onChange={set("start")}/></label>}
    <label className="block">End {f.emergency?"(optional: reopen manually)":""}<input className="input" type="datetime-local" required={!f.emergency} value={f.end} onChange={set("end")}/></label>
    <input className="input" placeholder="Reason" required maxLength={300} value={f.reason} onChange={set("reason")}/>
    <button className="btn">Preview and confirm closure</button></form>
    {error&&<p className="text-red-600">{error}</p>}
    {rows.map(c=><div className="card" key={c.id}><b>{c.emergency?"Emergency":"Planned"} · {c.reason}</b><div className="key-details my-2"><Detail label="Closure starts">{dateTimeLabel(c.start)}</Detail><Detail label="Reopens">{c.end?dateTimeLabel(c.end):"Manual reopening"}</Detail><Detail label="Scope">{c.service_id?(services.find(s=>s.id===c.service_id)?.name||"Service #"+c.service_id):"Entire business"}</Detail></div>{(!c.end||new Date(c.end)>new Date())&&<button className="btn-ghost" onClick={async()=>{if(await confirmAction("Reopen this availability? Previously cancelled bookings will not be restored automatically.",{title:"Reopen availability",confirmLabel:"Reopen"}))api.delete("/provider/closures/"+c.id).then(load).catch(e=>setError(errMsg(e)))}}>Reopen / remove closure</button>}</div>)}</div>;
}
