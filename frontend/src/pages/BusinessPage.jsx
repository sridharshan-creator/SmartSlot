import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api, { errMsg } from "../api";
import { useAuth } from "../AuthContext";
import { BookingRules, durationLabel, localDateTime, earliestStart } from "../components/BookingRules";
import { RatingSummary, ReviewPanel } from "../components/Reviews";

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function BusinessPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [biz, setBiz] = useState(null);
  const [svc, setSvc] = useState(null);
  const [date, setDate] = useState(today());
  const [slots, setSlots] = useState([]);
  const [slot, setSlot] = useState("");
  const [hours,setHours]=useState(1);
  const [eventStart,setEventStart]=useState("");
  const [eventEnd,setEventEnd]=useState("");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState({ type: "", text: "" });
  const selectedSlot = slots.find((s) => s.start === slot);
  const eventMinutes = eventStart && eventEnd ? (new Date(eventEnd)-new Date(eventStart))/60000 : 0;
  const [busy,setBusy]=useState(false);
  const eventError = svc?.booking_type==="event" && eventStart && eventEnd ? (eventMinutes < svc.min_hours*60 ? `Minimum event duration is ${svc.min_hours} hour(s).` : eventMinutes > svc.max_hours*60 ? `Maximum event duration is ${svc.max_hours} hours.` : "") : "";

  useEffect(() => { api.get(`/businesses/${id}`).then((r) => setBiz(r.data)).catch((e) => setMsg({ type: "err", text: errMsg(e) })); }, [id]);

  const loadSlots = () => {
    if (!svc || ["event","request"].includes(svc.booking_type)) return;
    api.get(`/services/${svc.id}/slots`, { params: { date, hours } }).then((r) => setSlots(r.data)).catch((e) => setMsg({ type: "err", text: errMsg(e) }));
  };
  useEffect(() => { setSlot(""); loadSlots(); }, [svc, date, hours]); // eslint-disable-line

  const book = async () => {
    if (!user) return nav("/login");
    if (user.role !== "customer") return setMsg({ type: "err", text: "Only customer accounts can book." });
    if (eventError) return setMsg({type:"err",text:eventError});
    setBusy(true);
    try {
      const {data} = await api.post("/bookings", { service_id: svc.id, start: svc.booking_type==="event"?eventStart.replace("T"," "):slot, end:eventEnd.replace("T"," "), hours, notes });
      setMsg({ type: "ok", text: data.status === "pending" ? "Request sent. Check My bookings for approval." : "Booked! Find your QR pass under My bookings." });
      setSlot(""); loadSlots();
    } catch (e) { setMsg({ type: "err", text: errMsg(e) }); loadSlots(); } finally {setBusy(false);}
  };

  if (!biz) return <p>{msg.text || "Loading…"}</p>;
  return (
    <div>
      <h1 className="text-2xl font-bold">{biz.name}</h1>
      <p className="text-slate-500">{biz.category} · {biz.city} {biz.phone && `· ${biz.phone}`}</p>
      <p className="my-3">{biz.description}</p>
      <RatingSummary data={biz} />
      <ReviewPanel key={id} endpoint={`/businesses/${id}/reviews`} />

      <h2 className="mb-2 font-semibold">1. Choose a service</h2>
      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        {biz.services.map((s) => (
          <button key={s.id} onClick={() => {setSvc(s);setHours(s.min_hours||1);setEventStart("");setEventEnd("");setNotes("");setDate(earliestStart(s).slice(0,10));setSlot("");setSlots([]);setMsg({type:"",text:""});}}
            className={`card text-left ${svc?.id === s.id ? "border-indigo-600 ring-1 ring-indigo-600" : ""}`}>
            <div className="font-medium">{s.name}</div>
            <div className="text-sm text-slate-500">{s.booking_type==="hourly"?"Hourly":s.booking_type==="event"?"Event package":s.booking_type==="request"?"Custom quote":s.duration_min+" min"} · ₹{s.price}{s.booking_type==="hourly"?"/hr":""}</div>
            <div className="mt-2 text-xs text-slate-600">{s.booking_type==="request"?"Estimated delivery: "+s.turnaround_days+" days":"Advance notice: "+durationLabel(s.effective_lead_minutes??s.lead_minutes)} · {(s.effective_approval_minutes??s.approval_minutes)>0?"Provider approval":"Instant confirmation"}</div>
          </button>
        ))}
      </div>

      {svc && <BookingRules service={svc} business={biz}/>}
      {svc && ["event","request"].includes(svc.booking_type) && <div className="card space-y-3">
        <h2 className="font-semibold">{svc.booking_type==="event"?"Event request":"Project request"}</h2>
        {svc.booking_type==="event"&&<>
          <label className="block">Start<input className="input" type="datetime-local" min={earliestStart(svc)} value={eventStart} onChange={e=>{const v=e.target.value;setEventStart(v);setEventEnd(v?localDateTime(new Date(new Date(v).getTime()+svc.min_hours*3600000)):"");}}/></label>
          <label className="block">End<input className="input" type="datetime-local" min={eventStart?localDateTime(new Date(new Date(eventStart).getTime()+svc.min_hours*3600000)):earliestStart(svc)} max={eventStart?localDateTime(new Date(new Date(eventStart).getTime()+svc.max_hours*3600000)):undefined} value={eventEnd} onChange={e=>setEventEnd(e.target.value)}/></label>
          {eventMinutes>0&&<p className="text-sm">Selected duration: {durationLabel(eventMinutes)}</p>}
          {eventError&&<p className="text-red-600 text-sm">{eventError}</p>}
        </>}
        <textarea className="input" maxLength={300} placeholder="Venue / requirements" value={notes} onChange={e=>setNotes(e.target.value)}/>
        <p>Starting price ₹{svc.price}. Provider will send a quotation for your approval.</p>
        <button className="btn" disabled={busy||(svc.booking_type==="event"?(!eventStart||!eventEnd||!!eventError||eventStart<earliestStart(svc)):!notes.trim())} onClick={book}>{busy?"Sending…":"Send request"}</button>
        {msg.text&&<p className={msg.type==="err"?"text-red-600":"text-green-700"}>{msg.text}</p>}
      </div>}
      {svc && !["event","request"].includes(svc.booking_type) && (
        <>
          <h2 className="mb-2 font-semibold">2. Pick a date and time</h2>
          {svc.booking_type==="hourly"&&<label className="block mb-2">Hours<input className="input" type="number" min={svc.min_hours} max={svc.max_hours} value={hours} onChange={e=>setHours(Number(e.target.value))}/></label>}
          <input type="date" className="input mb-3 max-w-xs" min={earliestStart(svc).slice(0,10)} value={date} onChange={(e) => setDate(e.target.value)} />
          
<div className="mb-4 flex flex-wrap gap-2">
  {slots.map((s) => (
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
      <div className="font-medium">{s.time}</div>
      <div className="text-xs">
        {s.available_seats} {s.available_seats === 1 ? "seat" : "seats"} left
      </div>
    </button>
  ))}

  {!slots.length && (
    <p className="text-sm text-slate-500">
      No slots on this date.
    </p>
  )}
</div>

         
{slot && selectedSlot && (
  <div className="card max-w-md">
    <h3 className="mb-3 text-lg font-semibold">
      Booking Summary
    </h3>

    <p className="mb-2 text-sm">
      Service: <b>{svc.name}</b> · ₹{svc.price*(svc.booking_type==="hourly"?hours:1)}
    </p>

    <p className="mb-2 text-sm">
      Date and time: <b>{slot}</b>
    </p>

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
        Your booking: 1 seat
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
      {svc.approval_minutes ? "Request appointment" : "Confirm booking"}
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
    </div>
  );
}

