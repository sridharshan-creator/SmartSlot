import React from "react";
export function durationLabel(minutes){
 const n=Number(minutes)||0;
 if(n<=0)return "No minimum";
 const days=Math.floor(n/1440),hours=Math.floor(n%1440/60),mins=n%60;
 return [days?days+" day"+(days===1?"":"s"):"",hours?hours+" hr":"",mins?mins+" min":""].filter(Boolean).join(" ");
}
export function localDateTime(d){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
export function earliestStart(s){
 const lead=s.effective_lead_minutes??s.lead_minutes??0;
 const approval=s.effective_approval_minutes??s.approval_minutes??0;
 const minutes=Math.max(lead,approval?121:1);
 return localDateTime(new Date(Math.ceil((Date.now()+minutes*60000)/60000)*60000));
}
export function BookingRules({service:s,business:b}){
 const kind=s.booking_type||"fixed",approval=s.effective_approval_minutes??s.approval_minutes??0;
 const lead=s.effective_lead_minutes??s.lead_minutes??0,quote=["event","request"].includes(kind);
 const details=[
 ["Booking type",({fixed:"Fixed appointment",hourly:"Hourly booking",event:"Event / package",request:"Project request"})[kind]],
 ["Price", "₹"+Number(s.price).toLocaleString("en-IN")+(kind==="hourly"?" per hour":quote?" starting price":" per booking")],
 ["Duration",kind==="fixed"?durationLabel(s.duration_min):kind==="hourly"||kind==="event"?s.min_hours+"–"+s.max_hours+" hours":s.turnaround_days+" days estimated delivery"],
 [kind==="request"?"Maximum active projects":"Service capacity",s.capacity],
 ["Advance booking",kind==="request"?"Request anytime":durationLabel(lead)],
 ["Confirmation",quote?"Provider quotation + customer acceptance":approval?"Provider approval required":"Instant confirmation"],
 ["Response time",approval? "Up to "+durationLabel(approval)+(kind==="request"?"":"; no later than 2 hours before start"):"Immediate"],
 ["Booking window",(s.booking_window_days??60)+" days"],
 ["Cancellation",kind==="request"?"Pending/quoted requests can be withdrawn; contact provider after confirmation":"Pending requests can be withdrawn; confirmed bookings require 2 hours notice"],
 ...(kind==="request"?[]:[["Rescheduling","At least 2 hours before start; subject to availability"],["No-show","May be marked after half the appointment duration if not checked in"]]),
 ...(quote?[["Quotation","Accept or decline within up to 24 hours"+(kind==="event"?" (and before the cancellation cutoff)":"")]]:[]),
 ...(b.category==="Photography"&&kind!=="request"?[["Shared team capacity",b.capacity+" teams across timed photography services"]]:[])
 ];
 return <section className="card mb-4 space-y-3"><h2 className="text-lg font-semibold">Booking details · {s.name}</h2>{s.description&&<p className="text-sm text-slate-600">{s.description}</p>}
 <dl className="grid gap-3 sm:grid-cols-2">{details.map(([label,value])=><div className="rounded-lg bg-slate-50 p-3" key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="font-medium text-sm">{value}</dd></div>)}</dl>
 {kind!=="request"&&<p className="text-sm text-indigo-700">Earliest eligible start: {earliestStart(s).replace("T"," ")} (actual availability may vary).</p>}
 <p className="text-xs text-slate-500">Provider closures and existing bookings may affect availability. {approval?"Unanswered requests expire and release capacity. ":""}{quote?"Final price is confirmed only after you accept the quotation.":""}</p></section>
}
