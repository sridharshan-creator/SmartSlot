import {useState,useEffect} from "react";
import api,{errMsg} from "../api";
function useAction(onChange){
  const [error,setError]=useState(""),[busy,setBusy]=useState(false);
  const run=async(url,data)=>{setBusy(true);setError("");try{await api.post(url,data);await onChange?.();}catch(e){setError(errMsg(e));}finally{setBusy(false);}};
  return {error,busy,run};
}
export function QuoteForm({booking:b,onChange}){
 const [price,setPrice]=useState(b.total_price??0),[delivery,setDelivery]=useState("");
 const {error,busy,run}=useAction(onChange);
 return <form className="w-full space-y-2 border-t pt-2" onSubmit={e=>{e.preventDefault();run("/provider/bookings/"+b.id+"/quote",{price:Number(price),delivery});}}>
 <label>Quote price (₹)<input className="input" type="number" min="0" step=".01" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
 {b.booking_type==="request"&&<label>Expected delivery<input className="input" type="datetime-local" required value={delivery} onChange={e=>setDelivery(e.target.value)}/></label>}
 <button className="btn" disabled={busy}>Send quotation</button>{error&&<p className="text-red-600">{error}</p>}</form>;
}
export function QuoteDecision({booking:b,onChange}){
 const {error,busy,run}=useAction(onChange);
 return <div className="w-full border-t pt-2"><p>Quotation: ₹{b.total_price} · End/delivery: {b.end}</p><p>Respond by {b.response_deadline?.replace("T"," ").slice(0,16)}</p>{[true,false].map(a=><button key={String(a)} className="btn-ghost" disabled={busy} onClick={()=>run("/bookings/"+b.id+"/quote",{accept:a})}>{a?"Accept quote":"Decline"}</button>)}{error&&<p className="text-red-600">{error}</p>}</div>;
}
export function Reschedule({booking:b,provider=false,onChange}){
 const [start,setStart]=useState(""),{error,busy,run}=useAction(onChange);
 const url="/bookings/"+b.id+"/reschedule";
 if(!b.can_provider_cancel)return null;
 return <div className="w-full space-y-2 border-t pt-2">
 {b.proposed_start&&<p>Proposed new time: {b.proposed_start.replace("T"," ").slice(0,16)}{!provider&&["accept","decline"].map(action=><button key={action} className="btn-ghost" disabled={busy} onClick={()=>run(url,{action})}>{action}</button>)}</p>}
 <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();run(url,{start});}}><input aria-label="New appointment time" className="input max-w-xs" type="datetime-local" required value={start} onChange={e=>setStart(e.target.value)}/><button className="btn-ghost" disabled={busy}>{provider?"Propose new time":"Reschedule"}</button></form>{error&&<p className="text-red-600">{error}</p>}</div>;
}
export function CodeCheckin({onChange}){
 const [code,setCode]=useState(""),[msg,setMsg]=useState("");
 const {error,busy,run}=useAction(async()=>{setCode("");setMsg("Checked in successfully");await onChange();});
 return <form className="card space-y-2" onSubmit={e=>{e.preventDefault();setMsg("");run("/provider/check-in",{code});}}><label>QR pass code<input className="input" required value={code} onChange={e=>setCode(e.target.value)} placeholder="Scan with a QR reader or paste SMARTSLOT code"/></label><button className="btn" disabled={busy}>Verify check-in</button>{error&&<p className="text-red-600">{error}</p>}{msg&&<p>{msg}</p>}</form>;
}
function dateKey(d){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
export function CalendarView(){
 const [rows,setRows]=useState([]),[closures,setClosures]=useState([]),[day,setDay]=useState(dateKey(new Date())),[error,setError]=useState("");
 useEffect(()=>{const load=()=>Promise.all([api.get("/provider/bookings"),api.get("/provider/closures")]).then(([a,b])=>{setRows(a.data);setClosures(b.data)}).catch(e=>setError(errMsg(e)));load();const t=setInterval(load,10000);return()=>clearInterval(t)},[]);
 const days=Array.from({length:7},(_,i)=>{const d=new Date(day+"T12:00");d.setDate(d.getDate()+i);return dateKey(d)});
 return <section className="space-y-3"><h2 className="font-semibold">Weekly schedule</h2><input className="input" type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value)}}/>{error&&<p>{error}</p>}<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">{days.map(d=><div className="card space-y-2" key={d}><b>{d}</b>{closures.filter(c=>c.start.slice(0,10)<=d&&(!c.end||c.end.slice(0,10)>=d)).map(c=><p key={c.id} className="bg-red-50 p-2 text-xs">Closed: {c.reason}</p>)}{rows.filter(b=>["confirmed","pending","quoted"].includes(b.status)&&b.start.slice(0,10)<=d&&b.end.slice(0,10)>=d).map(b=><div className="bg-indigo-50 p-2 text-xs" key={b.id}>{b.service.name}<br/>{b.start} – {b.end}<br/>{b.status}</div>)}</div>)}</div></section>;
}
export function SchedulingAnalytics(){
 const [rows,setRows]=useState([]),[error,setError]=useState("");
 useEffect(()=>{api.get("/admin/scheduling").then(r=>setRows(r.data)).catch(e=>setError(errMsg(e)))},[]);
 return <section className="card overflow-x-auto"><h2 className="font-semibold mb-2">Provider scheduling performance</h2>{error&&<p>{error}</p>}<table className="w-full text-sm"><thead><tr>{["Business","Total","Completed","Provider cancellations","Customer cancellations","No-shows","Emergency closures"].map(x=><th className="p-2 text-left" key={x}>{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t">{[r.name,r.total,r.completed,r.provider_cancelled,r.customer_cancelled,r.no_show,r.emergency].map((v,i)=><td key={i} className="p-2">{v}</td>)}</tr>)}</tbody></table></section>;
}
