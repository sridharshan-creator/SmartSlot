import {confirmAction} from "../uiFeedback";
import {useState} from "react";
import api,{errMsg} from "../api";
import {dateTimeLabel} from "./BookingDetails";
export default function ClosureReplacement({booking:b,onChange}){
 const [open,setOpen]=useState(false),[options,setOptions]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const load=async()=>{setOpen(true);setBusy(true);setError("");try{const r=await api.get("/bookings/"+b.id+"/replacement");setOptions(r.data)}catch(e){setError(errMsg(e))}finally{setBusy(false)}};
 const choose=async(start)=>{setBusy(true);setError("");try{await api.post("/bookings/"+b.id+"/replacement",start?{start}:{action:"decline"});onChange()}catch(e){setError(errMsg(e));setBusy(false)}};
 return <section className="w-full rounded-lg border border-indigo-200 bg-indigo-50 p-3 space-y-2"><h3 className="font-semibold">Your provider is closed</h3><p className="text-sm">Your original booking was cancelled because the provider is unavailable. Choose another time or keep the cancellation. A replacement may require provider approval or a new price offer.</p>
 <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy} onClick={load}>{open?"Refresh available times":"Choose another time"}</button><button className="btn-ghost" disabled={busy} onClick={async()=>{if(await confirmAction("Keep the cancellation and dismiss replacement options?",{title:"Keep cancellation",confirmLabel:"Keep cancellation"}))choose(null)}}>Keep cancellation</button></div>
 {open&&<div className="space-y-2">{busy?<p>Checking availability…</p>:options.length?options.map(t=><button key={t.start} className="block w-full rounded border bg-white p-3 text-left text-sm font-semibold" onClick={async()=>{if(await confirmAction("Request this replacement time?",{title:"Replacement appointment",confirmLabel:"Request time"}))choose(t.start)}}><strong className="key-emphasis">{dateTimeLabel(t.start)}</strong> — {dateTimeLabel(t.end)}</button>):<p className="text-sm">No replacement times are available right now. Try refreshing later or keep the cancellation.</p>}</div>}{error&&<p className="text-red-600 text-sm">{error}</p>}</section>
}
