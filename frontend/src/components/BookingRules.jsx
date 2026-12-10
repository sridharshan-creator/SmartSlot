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
 const minutes=Math.max(lead,approval?(s.cancellation_minutes??120)+1:1);
 return localDateTime(new Date(Math.ceil((Date.now()+minutes*60000)/60000)*60000));
}
export function friendlyDuration(minutes){
 const n=Math.max(0,Number(minutes)||0);
 const days=Math.floor(n/1440),hours=Math.floor(n%1440/60),mins=Math.floor(n%60);
 return [days?days+" day"+(days===1?"":"s"):"",hours?hours+" hour"+(hours===1?"":"s"):"",mins?mins+" minute"+(mins===1?"":"s"):""].filter(Boolean).join(" ")||"0 minutes";
}
export function BookingRules({service:s,business:b}){
 const kind=s.booking_type||"fixed",approval=s.effective_approval_minutes??s.approval_minutes??0;
 const lead=s.effective_lead_minutes??s.lead_minutes??0,quote=["event","request"].includes(kind);
 const notice=friendlyDuration(s.cancellation_minutes??120);
 const price="₹"+Number(s.price).toLocaleString("en-IN");
 const min=s.min_hours===1?"1 hour":s.min_hours+" hours";
 const max=s.max_hours+" hour"+(s.max_hours===1?"":"s")+(s.max_hours>=24&&s.max_hours%24===0?" ("+s.max_hours/24+" day"+(s.max_hours===24?"":"s")+")":"");
 const details=[
 ["How long does this service take?",kind==="fixed"?"Your appointment will last "+friendlyDuration(s.duration_min)+".":kind==="hourly"?"Choose a minimum of "+min+" and a maximum of "+max+". You can select whole hours.":kind==="event"?"Your event must last at least "+min+" and cannot exceed "+max+".":"The estimated delivery time is "+s.turnaround_days+" day"+(s.turnaround_days===1?"":"s")+". The provider will confirm your delivery date when sending the price offer."],
 ["How much will I pay?",kind==="hourly"?price+" per hour. Your total is calculated by multiplying the hourly price by the number of hours you choose.":quote?"Prices start at "+price+". The provider will send you a final price based on your requirements. You can decide whether to accept it.":"The price for one appointment is "+price+"."],
 ["When should I book?",kind==="request"?"You can send a request anytime, as long as the provider is available to take on new projects.":(lead?"Please book at least "+friendlyDuration(lead)+" before your "+(kind==="event"?"event":"appointment")+" begins. ":"You can book any available future time. ")+(approval&&lead<=(s.cancellation_minutes??120)?"Allow more than "+notice+" before the start so the provider has time to respond. ":"")+"You can book up to "+(s.booking_window_days??60)+" days in advance."],
 ["When will I receive a response?",approval?"The provider should respond to your request within "+(approval===1440?"24 hours":friendlyDuration(approval))+(kind==="request"?".":". If your booking starts sooner, the response deadline is "+notice+" before it begins, if that is earlier.")+" If there is no response by the deadline, your request will expire and you can try booking again.":"Your booking is confirmed immediately if the selected time is available."],
 ["When is my booking confirmed?",quote?"After you send your request, the provider will send you a price offer (quotation). Your booking is confirmed only when you accept it.":approval?"Your booking is confirmed once the provider accepts your request. Check My Bookings for updates.":"You will receive confirmation as soon as you book successfully."],
 ...(quote?[["How long do I have to accept the price?","You have up to 24 hours to accept or decline the provider's price offer"+(kind==="event"?", but you must respond at least "+notice+" before the event starts":"")+". Check the exact deadline in My Bookings."]]:[]),
 ["How many bookings can the provider handle?",kind==="request"?"The provider can work on up to "+s.capacity+" project"+(s.capacity===1?"":"s")+" for this service at the same time.":s.capacity===1?"The provider can accept one booking for this service at a time.":"The provider can accept up to "+s.capacity+" bookings for this service at the same time. Each booking reserves one place."],
 ["Can I cancel my booking?",kind==="request"?"You can withdraw your request before accepting the price offer. After confirmation, contact the provider if you need to cancel.":"You can withdraw your request before it is confirmed. Once confirmed, cancel at least "+notice+" before your "+(kind==="event"?"event":"appointment")+" begins."],
 ...(kind==="request"?[]:[["Can I change my booking time?","You can request another available time at least "+notice+" before your original booking begins. If the provider suggests a new time, you can choose whether to accept it."],["When can my booking be marked complete?","The provider can mark your service complete after you check in and at least half your scheduled booking time has passed. Your reserved time stays booked until the original end time."],["What if I arrive late?","If you have not checked in by the halfway point of your booked time, the provider may mark you as absent. For example, for a 1-hour appointment, this can happen after 30 minutes."]]),
 ...(b.category==="Photography"&&kind!=="request"?[["Will a photography team be available?","The studio has "+b.capacity+" shared team"+(b.capacity===1?"":"s")+". Your selected time is available only if a team is free for the entire booking."]]:[])
 ];
 return <section className="card mb-4 space-y-4"><div><h2 className="text-lg font-semibold">Before you book</h2><p className="text-sm text-slate-500">Everything you need to know about booking {s.name}.</p></div>{s.description&&<p className="text-sm text-slate-600">{s.description}</p>}
 <div className="rules-key-facts"><div><span>Price</span><strong>{quote?"From ":""}{price}{kind==="hourly"?"/hour":""}</strong></div><div><span>Duration / delivery</span><strong>{kind==="fixed"?friendlyDuration(s.duration_min):kind==="request"?s.turnaround_days+" days":min+" – "+max}</strong></div><div><span>Confirmation</span><strong>{approval?friendlyDuration(approval)+" response":"Instant"}</strong></div>{kind!=="request"&&<div><span>Cancellation notice</span><strong>{notice}</strong></div>}</div>
 <details className="rules-disclosure"><summary>Full booking rules and policies</summary><div className="grid gap-3 sm:grid-cols-2 mt-3">{details.map(([label,value])=><div className="rounded-lg border border-slate-200 bg-slate-50 p-4" key={label}><h3 className="font-semibold text-sm text-slate-800">{label}</h3><p className="mt-1 text-sm leading-relaxed text-slate-600">{value}</p></div>)}</div></details>
 {kind!=="request"&&<div className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-900"><b>When can I book from?</b><p>The earliest time you can request is <strong className="key-emphasis">{new Date(earliestStart(s)).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"})}</strong>. Choose an available time on or after this date.</p></div>}
 {s.last_minute_enabled&&<p className="text-sm text-indigo-700">If another customer cancels, you may be able to book the released time with shorter notice (at least {friendlyDuration(s.last_minute_notice)}). Reopened bookings have a 2-hour cancellation notice. Provider approval or a price offer may still be required.</p>}
 <p className="text-sm text-slate-600">If the provider is closed or fully booked, please choose another available time. You can follow your booking status in My Bookings.</p></section>
}
