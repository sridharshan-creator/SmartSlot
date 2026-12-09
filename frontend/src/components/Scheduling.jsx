import { useEffect, useState } from "react";
import api, { errMsg } from "../api";
export function Notifications(){
  const [rows,setRows]=useState([]),[open,setOpen]=useState(false),[error,setError]=useState("");
  const load=()=>api.get("/notifications").then(r=>setRows(r.data)).catch(e=>setError(errMsg(e)));
  useEffect(()=>{load();const t=setInterval(load,10000);return()=>clearInterval(t)},[]);
  return <div className="mb-3"><button className="btn-ghost" onClick={()=>setOpen(!open)}>Notifications ({rows.filter(n=>!n.read).length})</button>{open&&<div className="card space-y-2"><button className="btn-ghost" onClick={()=>api.post("/notifications/read").then(load).catch(e=>setError(errMsg(e)))}>Mark all read</button>{error&&<p>{error}</p>}{rows.map(n=><p key={n.id} className={n.read?"text-sm text-slate-500":"text-sm font-medium"}>{n.message}</p>)}</div>}</div>;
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
    if(!confirm("Close availability and release "+r.data.affected.length+" upcoming appointments? Customers will be notified and eligible bookings will receive replacement options."))return;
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
    {rows.map(c=><div className="card" key={c.id}><b>{c.emergency?"Emergency":"Planned"} · {c.reason}</b><p>{c.start.replace("T"," ").slice(0,16)} to {c.end?.replace("T"," ").slice(0,16)||"manual reopening"}</p>{(!c.end||new Date(c.end)>new Date())&&<button className="btn-ghost" onClick={()=>api.delete("/provider/closures/"+c.id).then(load).catch(e=>setError(errMsg(e)))}>Reopen / remove closure</button>}</div>)}</div>;
}
