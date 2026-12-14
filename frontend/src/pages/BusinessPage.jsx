import {ErrorPage} from "../components/ErrorPage";
import LoadingScreen from "../components/LoadingScreen";
import {DateCalendar} from "../components/WorkspaceDesign";
import { ChevronLeft, Check, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {useFavourites,FavouriteButton} from "../components/Enhancements";
import api, { errMsg } from "../api";
import { useAuth } from "../AuthContext";
import { BookingRules, durationLabel, friendlyDuration, localDateTime, earliestStart } from "../components/BookingRules";
import {ScheduleDetails,Detail,dateLabel,dateTimeLabel,timeLabel,money,addMinutes} from "../components/BookingDetails";
import { RatingSummary, ReviewPanel } from "../components/Reviews";

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function BusinessPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const favourites=useFavourites(user);
  const [searchParams]=useSearchParams();
  const requestedService=searchParams.get("service");
  const nav = useNavigate();
  const [biz, setBiz] = useState(null);
  const [businessError,setBusinessError]=useState(null);
  const [svc, setSvc] = useState(null);
  const [date, setDate] = useState(today());
  const [slots, setSlots] = useState([]);
  const [slotsLoading,setSlotsLoading]=useState(false);
  const [slotRefresh,setSlotRefresh]=useState(0);
  const [slot, setSlot] = useState("");
  const [hours,setHours]=useState(1);
  const [reopenedTimes,setReopenedTimes]=useState([]);
  const [specialSelection,setSpecialSelection]=useState(false);
  const [eventStart,setEventStart]=useState("");
  const [eventEnd,setEventEnd]=useState("");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState({ type: "", text: "" });
  const selectedSlot = slots.find((s) => s.start === slot);
  const eventMinutes = eventStart && eventEnd ? (new Date(eventEnd)-new Date(eventStart))/60000 : 0;
  const [busy,setBusy]=useState(false);
  const eventError = svc?.booking_type==="event" && eventStart && eventEnd ? (eventMinutes < svc.min_hours*60 ? `Please choose an event lasting at least ${friendlyDuration(svc.min_hours*60)}.` : eventMinutes > svc.max_hours*60 ? `Please choose an event lasting no more than ${friendlyDuration(svc.max_hours*60)}.` : "") : "";

  useEffect(() => { let active=true;setBusinessError(null);api.get(`/businesses/${id}`).then(r=>{if(!active)return;setBiz(r.data);if(requestedService){const s=r.data.services.find(x=>String(x.id)===requestedService);if(s){setSvc(s);setHours(s.min_hours||1);setDate(earliestStart(s).slice(0,10));}else setMsg({type:"err",text:"That service is no longer available. Please choose another service."});}}).catch(e=>{if(active){setBusinessError(e.response?.status||503);setMsg({type:"err",text:errMsg(e)})}});return()=>{active=false}; }, [id,requestedService]);

  useEffect(()=>{let active=true;setReopenedTimes([]);if(svc?.last_minute_enabled)api.get(`/services/${svc.id}/reopened`).then(r=>{if(active)setReopenedTimes(r.data)}).catch(()=>{});return()=>{active=false}},[svc,msg.type]);
  const loadSlots = () => setSlotRefresh(v=>v+1);
  useEffect(() => {
    setSlot(""); setSlots([]);
    if (!svc || ["event","request"].includes(svc.booking_type)) {setSlotsLoading(false);return;}
    if(!date || (svc.booking_type==="hourly"&&(!Number.isInteger(hours)||hours<svc.min_hours||hours>svc.max_hours))){setSlotsLoading(false);return;}
    let active=true;
    setSlotsLoading(true);
    api.get(`/services/${svc.id}/slots`, { params: { date, hours } })
      .then(r=>{if(active)setSlots(r.data)})
      .catch(e=>{if(active)setMsg({type:"err",text:errMsg(e)})})
      .finally(()=>{if(active)setSlotsLoading(false)});
    return()=>{active=false};
  }, [svc, date, hours, slotRefresh]);

  const book = async () => {
    if (!user) return nav("/login");
    if (user.role !== "customer") return setMsg({ type: "err", text: "Only customer accounts can book." });
    if (eventError) return setMsg({type:"err",text:eventError});
    if(busy)return;
    setBusy(true);
    try {
      const {data} = await api.post("/bookings", { service_id: svc.id, start: svc.booking_type==="event"?eventStart.replace("T"," "):slot, end:eventEnd.replace("T"," "), hours, notes });
      setMsg({ type: "ok", text: data.status === "pending" ? "Request sent. Check My bookings for approval." : "Booked! Find your QR pass under My bookings." });
      setSlot(""); loadSlots();
    } catch (e) { setMsg({ type: "err", text: errMsg(e) }); loadSlots(); } finally {setBusy(false);}
  };

  if (!biz) return businessError?<ErrorPage code={businessError===404?404:businessError>=500?503:500} detail={businessError===404?"This business may have been removed or is no longer available.":undefined}/>:<LoadingScreen message="Preparing your slots"/>;
  return (
    <div className="customer-page booking-page booking-profile-arrival">
      <button className="btn-ghost mb-4" onClick={()=>nav("/")}><ChevronLeft size={16}/> All businesses</button>
      <section className="discovery-panel workspace-hero mb-5"><span className="eyebrow">Discover / {biz.category}</span><h1 className="page-title">{biz.name}</h1>
      <p className="text-slate-500">{biz.category} · {biz.city} {biz.phone && `· ${biz.phone}`}</p>
      <p className="my-3">{biz.description}</p>
      <RatingSummary data={biz} />{user?.role==="customer"&&<div className="mt-3"><FavouriteButton business={biz} favourites={favourites}/>{favourites.error&&<p role="alert">{favourites.error}</p>}</div>}</section>
      <details className="card review-disclosure mb-4"><summary>Customer reviews</summary><ReviewPanel key={id} endpoint={`/businesses/${id}/reviews`} /></details>
      <div className="booking-progress" aria-label="Booking steps">{["Service","Schedule / requirements","Confirm / request"].map((label,i)=><div key={label} data-current={i===(svc?(slot||eventStart||svc.booking_type==="request"?2:1):0)}><span>{i+1}</span>{label}</div>)}</div><div className="booking-workbench"><section className="service-picker card">

      {requestedService&&<p className="mb-3 text-sm text-slate-500">Book again using the current price, availability and booking rules. Choose a new date and time or submit a fresh request.</p>}
      <h2 className="section-title step-heading"><span>01</span> Choose a service</h2>
      <div className="service-list">
        {biz.services.map((s) => (
          <button key={s.id} aria-pressed={svc?.id===s.id} onClick={() => {if(busy)return;setSvc(s);loadSlots();setSpecialSelection(false);setHours(s.min_hours||1);setEventStart("");setEventEnd("");setNotes("");setDate(earliestStart(s).slice(0,10));setSlot("");setSlots([]);setSlotsLoading(!["event","request"].includes(s.booking_type));setMsg({type:"",text:""});}}
            className={`card service-tile text-left ${svc?.id === s.id ? "border-indigo-500 ring-1 ring-indigo-500" : ""}`}>
            <div className="flex justify-between gap-2 font-semibold">{s.name}{svc?.id===s.id&&<Check size={18} className="text-indigo-600"/>}</div>
            <div className="text-sm text-slate-500">{s.booking_type==="hourly"?"Hourly":s.booking_type==="event"?"Event package":s.booking_type==="request"?"Custom quote":s.duration_min+" min"} · <strong className="service-price">{["event","request"].includes(s.booking_type)?"From ":""}{money(s.price)}{s.booking_type==="hourly"?"/hr":""}</strong></div>
            <div className="mt-2 text-xs text-slate-600">{s.booking_type==="request"?"Estimated delivery: "+s.turnaround_days+" days":((s.effective_lead_minutes??s.lead_minutes)>0?"Book at least "+friendlyDuration(s.effective_lead_minutes??s.lead_minutes)+" ahead":"Choose any available future time")} · {(s.effective_approval_minutes??s.approval_minutes)>0?"Wait for provider response":"Confirmed instantly"}</div>
          </button>
        ))}
      </div>

      </section><section className="schedule-workspace">{!svc&&<div className="card booking-empty"><h2 className="section-title">Choose your service</h2><p>Select a service to see its booking rules and available dates.</p></div>}{svc&&<div key={svc.id} className="booking-stage booking-profile-arrival"><BookingRules service={svc} business={biz}/>
      {svc?.last_minute_enabled&&reopenedTimes.length>0&&<section className="card mb-4 space-y-2"><h2 className="font-semibold">{svc.last_minute_label?"Last-minute availability":"Recently available times"}</h2><p className="text-sm">These times are available again after a cancellation. Reopened bookings can be cancelled at least 2 hours before the start.</p>{reopenedTimes.map(t=><button type="button" key={t.start+t.end} className="btn-ghost block text-left" onClick={()=>{setSpecialSelection(true);if(svc.booking_type==="event"){setEventStart(t.start.replace(" ","T"));setEventEnd(t.end.replace(" ","T"));}else{if(svc.booking_type==="hourly")setHours(Math.round((new Date(t.end.replace(" ","T"))-new Date(t.start.replace(" ","T")))/3600000));setDate(t.start.slice(0,10));}}}><strong>{dateTimeLabel(t.start)}</strong> – {dateTimeLabel(t.end)}</button>)}</section>}
      {svc && ["event","request"].includes(svc.booking_type) && <div className="card space-y-3">
        <h2 className="font-semibold">{svc.booking_type==="event"?"Event request":"Project request"}</h2>
        {svc.booking_type==="event"&&<>
          <label className="block">When does your event begin?<input className="input" type="datetime-local" min={specialSelection?today()+"T00:00":earliestStart(svc)} value={eventStart} onChange={e=>{const v=e.target.value;setEventStart(v);setEventEnd(v?localDateTime(new Date(new Date(v).getTime()+svc.min_hours*3600000)):"");}}/></label>
          <label className="block">When does your event finish?<input className="input" type="datetime-local" min={eventStart?localDateTime(new Date(new Date(eventStart).getTime()+svc.min_hours*3600000)):earliestStart(svc)} max={eventStart?localDateTime(new Date(new Date(eventStart).getTime()+svc.max_hours*3600000)):undefined} value={eventEnd} onChange={e=>setEventEnd(e.target.value)}/></label>
          {eventMinutes>0&&<><ScheduleDetails start={eventStart} end={eventEnd}/><p className="text-sm">Event duration: <strong className="key-emphasis">{friendlyDuration(eventMinutes)}</strong></p></>}
          {eventError&&<p className="text-red-600 text-sm">{eventError}</p>}
        </>}
        <textarea className="input" maxLength={300} placeholder="Tell the provider what you need (for example, venue and event requirements)" value={notes} onChange={e=>setNotes(e.target.value)}/>
        <div className="key-details"><Detail label="Starting price">{money(svc.price)}</Detail>{svc.booking_type==="request"&&<Detail label="Estimated delivery">{svc.turnaround_days} days</Detail>}</div><p className="text-sm">The provider will send you a final price to accept or decline.</p>
        <button className="btn" disabled={busy||(svc.booking_type==="event"?(!eventStart||!eventEnd||!!eventError||(!specialSelection&&eventStart<earliestStart(svc))):!notes.trim())} onClick={book}>{busy?"Sending…":"Send request"}</button>
        {svc.booking_type==="event"&&eventStart&&(!specialSelection&&eventStart<earliestStart(svc))&&<p className="text-red-600 text-sm">Please choose a start time on or after the earliest booking time shown above.</p>}
        {msg.text&&<p className={msg.type==="err"?"text-red-600":"text-green-700"}>{msg.text}</p>}
      </div>}
      {svc && !["event","request"].includes(svc.booking_type) && (
        <>
          <h2 className="mb-3 section-title step-heading"><span>02</span> Pick a date and time</h2>
          {svc.booking_type==="hourly"&&<label className="block mb-2">How many hours do you need?<input className="input" type="number" min={svc.min_hours} max={svc.max_hours} value={hours} onChange={e=>{setSlot("");setSlots([]);setSlotsLoading(true);setHours(Number(e.target.value))}}/></label>}
          <div className="card schedule-picker mb-4"><h3 className="section-title mb-3">Appointment date</h3><DateCalendar value={date} min={svc.last_minute_enabled?today():earliestStart(svc).slice(0,10)} max={addMinutes(today()+"T00:00",(svc.booking_window_days??60)*1440).slice(0,10)} onChange={v=>{setSlot("");setSlots([]);setSlotsLoading(true);setDate(v)}}/><label className="block text-xs mt-3">Or enter a date<input aria-label="Appointment date" type="date" className="input" min={svc.last_minute_enabled?today():earliestStart(svc).slice(0,10)} value={date} onChange={(e) => {setSlot("");setSlots([]);setSlotsLoading(true);setDate(e.target.value)}} /></label></div><h3 className="section-title mb-2">Available times</h3>
          
<div className="booking-slot-grid mb-4 flex flex-wrap gap-2" aria-busy={slotsLoading}>
  {slotsLoading&&<LoadingScreen compact message="Preparing your slots"/>}
  {!slotsLoading&&<div key={svc.id+":"+date+":"+hours+":"+slotRefresh} className="booking-profile-arrival flex flex-wrap gap-2 w-full">{slots.map((s) => (
    <button
      key={s.start}
      disabled={!s.available}
      onClick={() => setSlot(s.start)}
      className={`rounded-lg border px-3 py-2 text-sm ${
        slot === s.start
          ? "border-indigo-600 bg-indigo-600 text-white"
          : "bg-white"
      } disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
    >
      <div className="slot-time">{timeLabel(s.start)}{s.last_minute&&svc.last_minute_label?" · Last-minute":""}</div>
      <div className="text-xs">
        <strong>{s.available_seats}</strong> {s.available_seats === 1 ? "seat" : "seats"} left
      </div>
    </button>
  ))}</div>}

  {!slotsLoading&&!slots.length && (
    <p className="text-sm text-slate-500">
      No available appointment times for this date. Please choose another date.
    </p>
  )}
</div>

         
{slot && selectedSlot && (
  <div className="card booking-summary booking-profile-arrival space-y-2">
    <h3 className="mb-3 text-lg font-semibold">
      Booking Summary
    </h3>

    <h4 className="booking-service-title">{svc.name}</h4>
    <ScheduleDetails start={slot} end={addMinutes(slot,svc.booking_type==="hourly"?hours*60:svc.duration_min)} price={svc.price*(svc.booking_type==="hourly"?hours:1)} priceLabel="Total price"/>
    <p className="text-sm">Duration: <strong className="key-emphasis">{friendlyDuration(svc.booking_type==="hourly"?hours*60:svc.duration_min)}</strong></p>

    {selectedSlot.last_minute&&<p className="text-sm text-indigo-700">This reopened booking has a 2-hour cancellation notice.</p>}
    <div className="my-4 rounded-lg bg-indigo-50 p-4 text-indigo-900">
      <p className="text-sm">
        Total capacity: <b>{selectedSlot.capacity}</b>
      </p>

      <p className="text-sm">
        Already booked: <b>{selectedSlot.booked_seats}</b>
      </p>

      <p className="text-sm">
        Available seats: <b>{selectedSlot.available_seats}</b>
      </p>

      <hr className="my-2 border-indigo-200" />

      <p className="font-semibold">
        This booking reserves one place for you
      </p>

      <p className="text-sm">
        Remaining after booking:{" "}
        <b>{selectedSlot.available_seats - 1}</b>
      </p>
    </div>

    <textarea
      className="input mb-2"
      maxLength={300}
      placeholder="Notes (optional)"
      value={notes}
      onChange={(e) => setNotes(e.target.value)}
    />

    <button
      className="btn"
      onClick={book}
      disabled={busy||!selectedSlot.available}
    >
      {busy?"Submitting…":(svc.approval_minutes||(selectedSlot.last_minute&&svc.last_minute_approval)) ? "Request appointment" : "Confirm booking"}
    </button>
  </div>
)}

          {msg.text && (
            <p className={msg.type === "ok" ? "mt-3 text-green-600" : "mt-3 text-red-600"}>
              {msg.text}
            </p>
          )}
        </>
      )}
      </div>}</section></div>
    </div>
  );
}

