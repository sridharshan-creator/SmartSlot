import {confirmAction} from "../uiFeedback";
import {useState,useEffect} from "react";
import api,{errMsg} from "../api";
import QRCheckin from "./QRCheckin";
import {shiftDay} from "./Enhancements";
import {Detail,Deadline,StatusLabel,dateTimeLabel,timeLabel,money} from "./BookingDetails";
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
 return <div className="w-full border-t pt-2"><h3 className="booking-service-title">Provider quotation</h3><div className="key-details"><Detail label="Quoted price">{money(b.total_price)}</Detail><Detail label={b.booking_type==="request"?"Delivery deadline":"Event ends"}>{dateTimeLabel(b.end)}</Detail></div><Deadline label="Respond to quotation by" value={b.response_deadline}/>{[true,false].map(a=><button key={String(a)} className="btn-ghost" disabled={busy} onClick={async()=>{if(await confirmAction(a?"Accept the quoted price and confirm this booking?":"Decline the quote and release this booking?",{title:a?"Accept quote":"Decline quote",confirmLabel:a?"Accept":"Decline"}))run("/bookings/"+b.id+"/quote",{accept:a})}}>{a?"Accept quote":"Decline"}</button>)}{error&&<p className="text-red-600">{error}</p>}</div>;
}
export function Reschedule({booking:b,provider=false,onChange}){
 const [start,setStart]=useState(""),{error,busy,run}=useAction(onChange);
 const url="/bookings/"+b.id+"/reschedule";
 if(!b.can_provider_cancel)return null;
 return <div className="w-full space-y-2 border-t pt-2">
 {b.proposed_start&&<div className="space-y-2"><Deadline label="Proposed new appointment" value={b.proposed_start}/><Deadline label="Respond by" value={b.proposed_until}/><div className="flex flex-wrap gap-2">{!provider&&["accept","decline"].map(action=><button key={action} className="btn-ghost" disabled={busy} onClick={()=>run(url,{action})}>{action}</button>)}</div></div>}
 <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();run(url,{start});}}><input aria-label="New appointment time" className="input max-w-xs" type="datetime-local" required value={start} onChange={e=>setStart(e.target.value)}/><button className="btn-ghost" disabled={busy}>{provider?"Propose new time":"Reschedule"}</button></form>{error&&<p className="text-red-600">{error}</p>}</div>;
}
export function CodeCheckin(props){return <QRCheckin {...props}/>;}
function dateKey(d){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
export function CalendarView(){
 const [data,setData]=useState({bookings:[],closures:[]}),[day,setDay]=useState(dateKey(new Date())),[mode,setMode]=useState("week"),[status,setStatus]=useState("all"),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 const length=mode==="week"?7:1,end=shiftDay(day,length-1);
 useEffect(()=>{let active=true;setLoading(true);setError("");const load=()=>api.get("/provider/calendar",{params:{from:day,to:end}}).then(r=>{if(active){setData(r.data);setError("")}}).catch(e=>{if(active)setError(errMsg(e))}).finally(()=>{if(active)setLoading(false)});load();const t=setInterval(load,10000);return()=>{active=false;clearInterval(t)}},[day,end]);
 const days=Array.from({length},(_,i)=>shiftDay(day,i));
 return <section className="space-y-3"><div className="card space-y-3"><h2 className="section-title">Appointment calendar</h2><div className="flex flex-wrap gap-2 items-center"><button className="btn-ghost" onClick={()=>setDay(d=>shiftDay(d,-length))}>Previous</button><button className="btn-ghost" onClick={()=>setDay(dateKey(new Date()))}>Today</button><button className="btn-ghost" onClick={()=>setDay(d=>shiftDay(d,length))}>Next</button><input className="input max-w-xs" aria-label="Calendar start date" type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value)}}/></div><div className="flex flex-wrap gap-2">{["day","week"].map(m=><button key={m} className="category-chip" aria-pressed={mode===m} onClick={()=>setMode(m)}>{m==="day"?"Day":"Week"}</button>)}<select className="input max-w-xs" value={status} onChange={e=>setStatus(e.target.value)} aria-label="Calendar status">{["all","confirmed","pending","quoted","completed"].map(s=><option key={s}>{s}</option>)}</select></div><p className="text-sm text-slate-500">Projects appear on the delivery date. Completed appointments and closures are visible for context.</p></div>{error&&<p role="alert">{error}</p>}{loading?<p role="status">Loading schedule…</p>:<div className={mode==="week"?"grid gap-2 sm:grid-cols-2 lg:grid-cols-7":"grid gap-2"}>{days.map(d=>{const bookings=data.bookings.filter(b=>(status==="all"||b.status===status)&&(b.type==="request"?b.end.slice(0,10)===d:b.start<shiftDay(d,1)+"T00:00:00"&&b.end>d+"T00:00:00"));const closures=data.closures.filter(c=>c.start<shiftDay(d,1)+"T00:00:00"&&(!c.end||c.end>d+"T00:00:00"));return <div key={d} className="card space-y-2 min-w-0"><b className="key-emphasis">{new Date(d+"T12:00:00").toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"})}</b><p className="text-xs text-slate-500">{bookings.length} booking(s)</p>{closures.map(c=><p key={c.id} className="bg-red-50 p-2 text-xs break-words">Closed: {c.reason} {c.service_id?"(service #"+c.service_id+")":""}</p>)}{bookings.map(b=><div className="bg-indigo-50 p-2 text-xs break-words" key={b.id}><b>{b.service}</b><p>{b.customer}</p><p className="calendar-time">{b.type==="request"?"Delivery · "+dateTimeLabel(b.end):b.start.slice(0,10)===b.end.slice(0,10)?timeLabel(b.start)+" – "+timeLabel(b.end):dateTimeLabel(b.start)+" – "+dateTimeLabel(b.end)}</p><StatusLabel status={b.status}/><p>#{b.id}</p></div>)}{!bookings.length&&!closures.length&&<p className="text-xs text-slate-500">No scheduled activity</p>}</div>})}</div>}</section>;
}
export function SchedulingAnalytics(){
 const [rows,setRows]=useState([]),[error,setError]=useState("");
 useEffect(()=>{api.get("/admin/scheduling").then(r=>setRows(r.data)).catch(e=>setError(errMsg(e)))},[]);
 return <section className="card overflow-x-auto"><h2 className="font-semibold mb-2">Provider scheduling performance</h2>{error&&<p>{error}</p>}<table className="w-full text-sm"><thead><tr>{["Business","Total","Completed","Provider cancellations","Customer cancellations","No-shows","Emergency closures"].map(x=><th className="p-2 text-left" key={x}>{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t">{[r.name,r.total,r.completed,r.provider_cancelled,r.customer_cancelled,r.no_show,r.emergency].map((v,i)=><td key={i} className="p-2">{v}</td>)}</tr>)}</tbody></table></section>;
}
