import {confirmAction} from "../uiFeedback";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarDays, BriefcaseBusiness, Clock, Store, Star, CalendarOff, CalendarRange } from "lucide-react";
import {BookingDetails,Detail,Deadline,StatusLabel,money,dateTimeLabel} from "../components/BookingDetails";
import { friendlyDuration } from "../components/BookingRules";
import { useEffect, useState } from "react";
import api, { errMsg } from "../api";
import { ReviewPanel } from "../components/Reviews";
import { CalendarView, QuoteForm, Reschedule, CodeCheckin } from "../components/Flexible";
import {Reports} from "../components/Enhancements";
import { Closures, Notifications } from "../components/Scheduling";
import CategorySelect, { useBusinessCategories } from "../components/CategorySelect";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const tabs = ["Bookings", "Services", "Hours", "Profile", "Reviews", "Closures", "Calendar", "Reports"];

function Bookings() {
  const [rows, setRows] = useState([]);
  const [ready,setReady]=useState(false);
  const [filter,setFilter]=useState("all");
  const [error, setError] = useState("");
  const load = () => api.get("/provider/bookings").then((r) => setRows(r.data)).catch((e) => setError(errMsg(e))).finally(()=>setReady(true));
  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);
  const mark = async (id, status) => {
    const prompts={no_show:"Confirm the customer has not arrived?",cancelled:"Cancel this appointment and notify the customer?",rejected:"Reject this booking request?",completed:"Mark this appointment as completed?"};
    if(prompts[status]&&!(await confirmAction(prompts[status],{title:"Update appointment",confirmLabel:status==="cancelled"?"Cancel booking":"Confirm"})))return;
    try { await api.post(`/provider/bookings/${id}/status`, { status }); setError(""); load(); } catch (e) { setError(errMsg(e)); load(); }
  };
  if(!ready)return <div className="card space-y-3" role="status" aria-label="Loading bookings"><div className="skeleton h-8 w-1/2"/><div className="skeleton h-28 w-full"/></div>;
  return (
    <div className="space-y-2 sync-arrival">
      <CodeCheckin onChange={load}/>
      {error && <p className="text-red-600">{error}</p>}
      <div className="metric-bento grid grid-cols-2 gap-2 sm:grid-cols-4 mb-4">{[["Confirmed",rows.filter(b=>b.status==="confirmed").length],["Awaiting response",rows.filter(b=>["pending","quoted"].includes(b.status)).length],["Completed",rows.filter(b=>b.status==="completed").length],["Total loaded",rows.length]].map(([label,value])=><div key={label} className="provider-metric"><p className="text-xs text-slate-600">{label}</p><strong className="text-2xl text-indigo-700 tabular-nums">{value}</strong></div>)}</div>
      <div className="scroll-strip" aria-label="Booking filters">{[["all","All"],["confirmed","Confirmed"],["pending","Pending"],["quoted","Quoted"],["completed","Completed"],["cancelled","Cancelled"],["no_show","No-show"]].map(([k,label])=><button key={k} className="category-chip" aria-pressed={filter===k} onClick={()=>setFilter(k)}>{label}</button>)}</div>
      {rows.filter(b=>filter==="all"||b.status===filter).map((b) => (
        <div key={b.id} className="card provider-row booking-tile">
          <div className="booking-card-information">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="booking-service-title">{b.service.name}</h2><StatusLabel status={b.status}/></div>
            <p className="booking-context">{b.customer.name} <span className="text-sm text-slate-500 font-normal">· {b.customer.email}</span></p>
            <p className="text-xs text-slate-500">Booking #{b.id} · {b.booking_type||"fixed"}</p>
            <BookingDetails booking={b}/>
            {b.status==="confirmed"&&b.booking_type!=="request"&&!b.can_provider_complete&&b.completion_available_at&&<Deadline label="Completion eligible from (check-in required)" value={b.completion_available_at}/>}
          </div>
          {b.status === "pending" && ["event","request"].includes(b.booking_type) && <QuoteForm booking={b} onChange={load}/>}
          {b.status === "pending" && <div className="flex gap-2">{!["event","request"].includes(b.booking_type)&&<button className="btn" onClick={() => mark(b.id,"confirmed")}>Accept</button>}<button className="btn-ghost" onClick={() => mark(b.id,"rejected")}>Reject</button></div>}
          {b.status === "confirmed" && b.booking_type!=="request" && <Reschedule booking={b} provider onChange={load}/>}
          {b.status === "confirmed" && (
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-ghost" disabled={!b.can_check_in} onClick={() => mark(b.id,"check_in")}>Check in</button>
              <button className="btn-ghost text-red-600" disabled={!b.can_no_show} onClick={() => mark(b.id,"no_show")}>No-show</button>
              <button className="btn-ghost disabled:opacity-40 disabled:cursor-not-allowed" disabled={!b.can_provider_complete} onClick={() => mark(b.id, "completed")}>Complete</button>
              <button className="btn-ghost text-red-600 disabled:opacity-40 disabled:cursor-not-allowed" disabled={!b.can_provider_cancel} onClick={() => mark(b.id, "cancelled")}>Cancel</button>
              {!b.can_provider_cancel && <p className="w-full text-xs text-slate-500">Cancellation closes {friendlyDuration(b.cancellation_minutes??120)} before the appointment.</p>}
              {!b.can_provider_complete && <p className="w-full text-xs text-slate-500">{!b.checked_in_at?"Check in the customer before completing the appointment.":b.completion_available_at?"You can complete this appointment from "+new Date(b.completion_available_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"medium"})+". At least half the scheduled time must pass.":"Completion is not available yet."}</p>}
              {b.can_provider_complete&&b.booking_type!=="request"&&<p className="w-full text-xs text-slate-500">Mark complete when the service is finished. The original time remains reserved until "+b.end+".</p>}
            </div>
          )}
        </div>
      ))}
      {!rows.some(b=>filter==="all"||b.status===filter)&&<div className="card text-center text-slate-500 py-6">No bookings in this view.</div>}
    </div>
  );
}

function TimeFields({label,value,onChange,max=10080,min=0,help}){
  const total=Number(value)||0;
  const hours=Math.floor(total/60),minutes=total%60;
  return <fieldset className="min-w-0 space-y-1">
    <legend className="text-sm font-medium">{label}</legend>
    {help&&<p className="text-xs text-slate-500">{help}</p>}
    <div className="grid grid-cols-2 gap-3">
      <label className="block min-w-0 text-xs text-slate-600">Hours
        <input className="input mt-1 w-full" type="number" min={0} max={Math.floor(max/60)} step={1} required value={hours} onChange={e=>{const h=e.target.valueAsNumber;if(Number.isInteger(h)&&h>=0&&h<=Math.floor(max/60))onChange(Math.min(max,h*60+minutes));}}/>
      </label>
      <label className="block min-w-0 text-xs text-slate-600">Minutes
        <input className="input mt-1 w-full" type="number" min={0} max={Math.min(59,max-hours*60)} step={1} required value={minutes} onChange={e=>{const m=e.target.valueAsNumber;if(Number.isInteger(m)&&m>=0&&m<=59&&hours*60+m<=max)onChange(hours*60+m);}}/>
      </label>
    </div>
    <p className={total<min?"text-xs text-red-600":"text-xs text-slate-500"}><strong className="key-emphasis">{total<min?"Minimum: "+friendlyDuration(min):total===0?"0 hours, 0 minutes":friendlyDuration(total)}</strong></p>
  </fieldset>;
}

function Services() {
  const [ready,setReady]=useState(false);
  const empty = { name: "", description: "", duration_min: 30, price: 0, capacity: 1, lead_minutes: 0, approval_minutes: 0, cancellation_minutes:120, last_minute_enabled:false,last_minute_notice:1440,last_minute_approval:true,last_minute_label:true, booking_type:"fixed", min_hours:1,max_hours:8,turnaround_days:3 };
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");
  const load = () => api.get("/provider/services").then((r) => setRows(r.data.filter((s) => s.active))).catch(e=>setError(errMsg(e))).finally(()=>setReady(true));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    if ((f.booking_type||"fixed")==="fixed" && Number(f.duration_min)<5) {setError("Appointment duration must be at least 5 minutes.");return;}
    try {
      if (editId) await api.put(`/provider/services/${editId}`, f);
      else await api.post("/provider/services", f);
      setF(empty); setEditId(null); setError(""); load();
    } catch (err) { setError(errMsg(err)); }
  };
  const del = async (id) => { if (!(await confirmAction("Remove this service from new bookings? Existing booking history will remain.",{title:"Remove service",confirmLabel:"Remove"})))return;try{await api.delete(`/provider/services/${id}`);load()}catch(e){setError(errMsg(e))} };

  if(!ready)return <div className="card space-y-3" role="status" aria-label="Loading services"><div className="skeleton h-8 w-1/2"/><div className="skeleton h-40 w-full"/></div>;
  return (
    <div className="grid gap-4 md:grid-cols-2 sync-arrival">
      <form onSubmit={save} className="card provider-form space-y-4">
        <h3 className="section-title">{editId ? "Edit service" : "Add service"}</h3>
        <label className="block text-sm font-medium">Service name<input className="input mt-1" placeholder="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="block text-sm font-medium">Description<input className="input mt-1" placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <label className="block text-sm">Booking type<select className="input" value={f.booking_type||"fixed"} onChange={e=>setF({...f,booking_type:e.target.value})}>{["fixed","hourly","event","request"].map(k=><option key={k}>{k}</option>)}</select></label>
        {["hourly","event"].includes(f.booking_type)&&<div className="grid grid-cols-2 gap-2">{["min_hours","max_hours"].map(k=><label key={k}>{k==="min_hours"?"Minimum duration (hours)":"Maximum duration (hours)"}<input className="input mt-1 w-full" type="number" min="1" max="72" value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})}/></label>)}</div>}
        {f.booking_type==="request"&&<label>Turnaround days<input className="input" type="number" min="1" max="60" value={f.turnaround_days} onChange={e=>setF({...f,turnaround_days:e.target.value})}/></label>}
        {(f.booking_type||"fixed")==="fixed"&&<TimeFields label="Appointment duration" value={f.duration_min} min={5} max={480} onChange={v=>setF(prev=>({...prev,duration_min:v}))} help="How long will one appointment take?"/>}
        <label className="block text-sm font-medium">{f.booking_type==="hourly"?"Price per hour (₹)": ["event","request"].includes(f.booking_type)?"Starting price (₹)":"Price per appointment (₹)"}<input className="input mt-1" type="number" min={0} step="0.01" required value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })}/></label>
        <label className="block text-sm">{f.booking_type==="request"?"Maximum active projects":"Seats / teams available"}
          <input className="input mt-1" type="number" min={1} max={50} required value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} />
        </label>
        {f.booking_type!=="request"&&<TimeFields label="Advance booking" value={f.lead_minutes} onChange={v=>setF(prev=>({...prev,lead_minutes:v}))} help="How early should customers book before their appointment or event begins?"/>}
        <label className="block text-sm">Cancellation notice<select className="input" value={[120,360,720,1440,2880,4320,10080].includes(Number(f.cancellation_minutes))?Number(f.cancellation_minutes):"custom"} onChange={e=>setF({...f,cancellation_minutes:e.target.value==="custom"?180:Number(e.target.value)})}>{[120,360,720,1440,2880,4320,10080].map(n=><option key={n} value={n}>{friendlyDuration(n)} before start</option>)}<option value="custom">Custom notice</option></select></label>
        {![120,360,720,1440,2880,4320,10080].includes(Number(f.cancellation_minutes))&&<label className="block text-sm">Custom notice in minutes<input className="input" type="number" min="120" max="43200" value={f.cancellation_minutes} onChange={e=>setF({...f,cancellation_minutes:e.target.value})}/></label>}
        <p className="text-xs text-slate-500">Applies to both customer and provider cancellations and rescheduling. Existing bookings keep their original policy.</p>
        <TimeFields label="Approval response time" value={f.approval_minutes} onChange={v=>setF(prev=>({...prev,approval_minutes:v}))} help={["event","request"].includes(f.booking_type)?"How much time do you need to send a price offer? If both fields are zero, the default is 24 hours.":"How much time do you need to accept or reject a request? Set both fields to zero to confirm bookings automatically."}/>
        {f.booking_type!=="request"&&<fieldset className="rounded-lg border p-3 space-y-2"><legend className="font-medium text-sm">Last-minute availability</legend><label className="flex gap-2 text-sm"><input type="checkbox" checked={!!f.last_minute_enabled} onChange={e=>setF({...f,last_minute_enabled:e.target.checked})}/>Allow customers to book times released by cancellations</label>{f.last_minute_enabled&&<><TimeFields label="Minimum advance notice" value={f.last_minute_notice??1440} onChange={v=>setF(prev=>({...prev,last_minute_notice:v}))}/><label className="flex gap-2 text-sm"><input type="checkbox" checked={f.last_minute_approval!==false} onChange={e=>setF({...f,last_minute_approval:e.target.checked})}/>Require manual approval for reopened times (standard approval rules still apply)</label><label className="flex gap-2 text-sm"><input type="checkbox" checked={f.last_minute_label!==false} onChange={e=>setF({...f,last_minute_label:e.target.checked})}/>Display a last-minute availability label</label><p className="text-xs text-slate-500">Reopened bookings have a 2-hour cancellation notice. Event quotations remain mandatory. Only times released by customer cancellations qualify.</p></>}</fieldset>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <button className="btn">{editId ? "Update" : "Add"}</button>
          {editId && <button type="button" className="btn-ghost" onClick={() => { setEditId(null); setF(empty); }}>Cancel</button>}
        </div>
      </form>
      <div className="space-y-2">
        {rows.map((s) => (
          <div key={s.id} className="card provider-row">
            <div className="booking-card-information"><h3 className="booking-service-title">{s.name}</h3><div className="key-details"><Detail label={["event","request"].includes(s.booking_type)?"Starting price":"Price"}>{money(s.price)}{s.booking_type==="hourly"?"/hour":""}</Detail><Detail label="Duration / delivery">{s.booking_type==="event"||s.booking_type==="hourly"?s.min_hours+"–"+s.max_hours+" hours":s.booking_type==="request"?s.turnaround_days+" days":friendlyDuration(s.duration_min)}</Detail><Detail label="Capacity">{s.capacity} {s.booking_type==="request"?"projects":"places"}</Detail><Detail label="Advance notice">{friendlyDuration(s.effective_lead_minutes??s.lead_minutes)}</Detail><Detail label="Response">{(s.effective_approval_minutes??s.approval_minutes)?friendlyDuration(s.effective_approval_minutes??s.approval_minutes):"Instant"}</Detail>{s.booking_type!=="request"&&<Detail label="Cancellation notice">{friendlyDuration(s.cancellation_minutes??120)}</Detail>}</div></div>
            <div className="flex gap-2">
              <button className="btn-ghost" onClick={() => { setEditId(s.id); setF(s); }}>Edit</button>
              <button className="btn-ghost text-red-600" onClick={() => del(s.id)}>Remove</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Hours() {
  const [rules, setRules] = useState([]);
  const [msg, setMsg] = useState("");
  useEffect(() => { api.get("/provider/availability").then((r) => setRules(r.data)); }, []);
  const upd = (i, k, v) => setRules(rules.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    try { await api.put("/provider/availability", rules); setMsg("Saved."); } catch (e) { setMsg(errMsg(e)); }
  };
  return (
    <div className="card provider-form max-w-3xl space-y-3">
      <p className="text-sm text-slate-500">Weekly working hours. Add several rows for a day to create breaks.</p>
      {rules.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(65px,1fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_auto] items-center gap-2">
          <select className="input min-w-0" value={r.weekday} onChange={(e) => upd(i, "weekday", +e.target.value)}>
            {DAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}
          </select>
          <input className="input" type="time" value={r.start} onChange={(e) => upd(i, "start", e.target.value)} />
          <input className="input" type="time" value={r.end} onChange={(e) => upd(i, "end", e.target.value)} />
          <button className="btn-ghost" onClick={() => setRules(rules.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <div className="flex gap-2">
        <button className="btn-ghost" onClick={() => setRules([...rules, { weekday: 0, start: "09:00", end: "17:00" }])}>+ Add hours</button>
        <button className="btn" onClick={save}>Save</button>
      </div>
      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}

function Profile() {
  const { categories, error: categoryError } = useBusinessCategories();
  const [b, setB] = useState(null);
  const [msg, setMsg] = useState("");
  const [locLoading, setLocLoading] = useState(false);

  useEffect(() => {
    api.get("/provider/business")
      .then((r) => setB(r.data))
      .catch((e) => setMsg(errMsg(e)));
  }, []);

  if (!b) return <p>Loading profile...</p>;

  const set = (k) => (e) =>
    setB({ ...b, [k]: e.target.value });

  const getLocation = () => {
    if (!navigator.geolocation) {
      setMsg("Geolocation is not supported by this browser.");
      return;
    }

    setLocLoading(true);
    setMsg("Detecting your location...");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setB((prev) => ({
          ...prev,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        }));

        setLocLoading(false);
        setMsg("Location detected. Click Save to update your profile.");
      },
      (error) => {
        setLocLoading(false);

        const messages = {
          1: "Location permission was denied. Allow location access in your browser.",
          2: "Your location is currently unavailable.",
          3: "Location request timed out. Please try again."
        };

        setMsg(messages[error.code] || "Unable to detect location.");
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    );
  };

  const save = async (e) => {
    e.preventDefault();

    try {
      await api.put("/provider/business", {
        ...b,
        latitude: b.latitude === "" ? null : b.latitude,
        longitude: b.longitude === "" ? null : b.longitude
      });

      setMsg("Profile and location saved successfully.");
    } catch (err) {
      setMsg(errMsg(err));
    }
  };

  return (
    <form onSubmit={save} className="card provider-form max-w-2xl space-y-4">

      <h2 className="text-lg font-semibold">
        Business Profile
      </h2>

      <input
        className="input"
        value={b.name || ""}
        onChange={set("name")}
        placeholder="Business Name"
      />

      <CategorySelect value={b.category} onChange={set("category")} categories={categories} error={categoryError} />

      <input
        className="input"
        value={b.city || ""}
        onChange={set("city")}
        placeholder="City"
      />

      <input
        className="input"
        value={b.phone || ""}
        onChange={set("phone")}
        placeholder="Phone"
      />

      <textarea
        className="input"
        value={b.description || ""}
        onChange={set("description")}
        placeholder="Description"
      />

      <label className="block text-sm font-medium">
        Business Location
      </label>

      <button
        type="button"
        className="btn-ghost w-full"
        onClick={getLocation}
        disabled={locLoading}
      >
        <span>📍</span>
        {locLoading ? "Detecting location..." : "Use My Current Location"}
      </button>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs text-slate-500">
            Latitude
          </label>
          <input
            className="input"
            type="number"
            step="any"
            value={b.latitude ?? ""}
            onChange={set("latitude")}
            placeholder="Latitude"
          />
        </div>

        <div>
          <label className="text-xs text-slate-500">
            Longitude
          </label>
          <input
            className="input"
            type="number"
            step="any"
            value={b.longitude ?? ""}
            onChange={set("longitude")}
            placeholder="Longitude"
          />
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Your coordinates help customers discover your business within 25 km.
      </p>

      {b.category==="Photography"&&<label className="block">Shared photography teams<input className="input" type="number" min="1" max="50" value={b.capacity} onChange={set("capacity")}/></label>}
      <p className="text-xs text-slate-500">Set seat capacity separately for each service in the Services tab.</p>

      <button className="btn w-full">
        Save Profile
      </button>

      {msg && (
        <p className="text-sm text-indigo-700">
          {msg}
        </p>
      )}
    </form>
  );
}
function ProviderReviews() { return <ReviewPanel endpoint="/provider/reviews" />; }
export default function ProviderDashboard() {
  const [tab,setTab]=useState("Bookings"),reduce=useReducedMotion();
  const View={Bookings,Services,Hours,Profile,Reviews:ProviderReviews,Closures,Calendar:CalendarView,Reports:()=> <Reports role="provider"/>}[tab];
  const icons={Bookings:CalendarDays,Services:BriefcaseBusiness,Hours:Clock,Profile:Store,Reviews:Star,Closures:CalendarOff,Calendar:CalendarRange,Reports:BriefcaseBusiness};
  return <div className="workspace-page">
    <section className="discovery-panel provider-hero workspace-hero"><span className="eyebrow">Business / Workspace</span><h1 className="page-title">Provider dashboard</h1><p className="mt-2 text-sm text-slate-600">Manage your appointments, services and business availability.</p></section>
    <nav className="provider-tabs mb-4" aria-label="Provider dashboard sections">
      {tabs.map(t=>{const Icon=icons[t];return <button key={t} type="button" className="nav-pill" aria-pressed={tab===t} onClick={()=>setTab(t)}>{tab===t&&<motion.span className="nav-indicator" layoutId="provider-tab" transition={{type:reduce?"tween":"spring",duration:reduce?0:.38,bounce:.12}}/>}<Icon size={17} strokeWidth={1.8}/>{t}</button>})}
    </nav>
    <Notifications/>
    <section key={tab} className={["Bookings","Services"].includes(tab)?"":"sync-arrival"}><View/></section>
  </div>;
}
