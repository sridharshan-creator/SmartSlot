import { friendlyDuration } from "../components/BookingRules";
import { useEffect, useState } from "react";
import api, { errMsg } from "../api";
import { ReviewPanel } from "../components/Reviews";
import { CalendarView, QuoteForm, Reschedule, CodeCheckin } from "../components/Flexible";
import { Closures, Notifications } from "../components/Scheduling";
import CategorySelect, { useBusinessCategories } from "../components/CategorySelect";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const tabs = ["Bookings", "Services", "Hours", "Profile", "Reviews", "Closures", "Calendar"];

function Bookings() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const load = () => api.get("/provider/bookings").then((r) => setRows(r.data)).catch((e) => setError(errMsg(e)));
  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);
  const mark = async (id, status) => {
    try { await api.post(`/provider/bookings/${id}/status`, { status }); setError(""); load(); } catch (e) { setError(errMsg(e)); load(); }
  };
  return (
    <div className="space-y-2">
      <CodeCheckin onChange={load}/>
      {error && <p className="text-red-600">{error}</p>}
      {rows.map((b) => (
        <div key={b.id} className="card flex flex-wrap items-center justify-between gap-2">
          <div>
            <b>{b.service.name}</b> — {b.customer.name} ({b.customer.email})
            <div className="text-sm text-slate-500">{b.start} · {b.status}{b.notes && ` · "${b.notes}"`}</div>
          </div>
          {b.status === "pending" && ["event","request"].includes(b.booking_type) && <QuoteForm booking={b} onChange={load}/>}
          {b.status === "pending" && <div className="flex gap-2">{!["event","request"].includes(b.booking_type)&&<button className="btn" onClick={() => mark(b.id,"confirmed")}>Accept</button>}<button className="btn-ghost" onClick={() => mark(b.id,"rejected")}>Reject</button></div>}
          {b.status === "confirmed" && b.booking_type!=="request" && <Reschedule booking={b} provider onChange={load}/>}
          {b.status === "confirmed" && (
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-ghost" disabled={!b.can_check_in} onClick={() => mark(b.id,"check_in")}>Check in</button>
              <button className="btn-ghost text-red-600" disabled={!b.can_no_show} onClick={() => {if(confirm("Confirm customer has not arrived?")) mark(b.id,"no_show");}}>No-show</button>
              <button className="btn-ghost disabled:opacity-40 disabled:cursor-not-allowed" disabled={!b.can_provider_complete} onClick={() => mark(b.id, "completed")}>Complete</button>
              <button className="btn-ghost text-red-600 disabled:opacity-40 disabled:cursor-not-allowed" disabled={!b.can_provider_cancel} onClick={() => mark(b.id, "cancelled")}>Cancel</button>
              {!b.can_provider_cancel && <p className="w-full text-xs text-slate-500">Cancellation closes {friendlyDuration(b.cancellation_minutes??120)} before the appointment.</p>}
              {!b.can_provider_complete && <p className="w-full text-xs text-slate-500">Completion requires customer check-in.</p>}
            </div>
          )}
        </div>
      ))}
      {!rows.length && <p className="text-slate-500">No bookings yet.</p>}
    </div>
  );
}

function Services() {
  const empty = { name: "", description: "", duration_min: 30, price: 0, capacity: 1, lead_minutes: 0, approval_minutes: 0, cancellation_minutes:120, booking_type:"fixed", min_hours:1,max_hours:8,turnaround_days:3 };
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");
  const load = () => api.get("/provider/services").then((r) => setRows(r.data.filter((s) => s.active)));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      if (editId) await api.put(`/provider/services/${editId}`, f);
      else await api.post("/provider/services", f);
      setF(empty); setEditId(null); setError(""); load();
    } catch (err) { setError(errMsg(err)); }
  };
  const del = async (id) => { if (confirm("Remove this service?")) { await api.delete(`/provider/services/${id}`); load(); } };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <form onSubmit={save} className="card space-y-2">
        <h3 className="font-semibold">{editId ? "Edit service" : "Add service"}</h3>
        <input className="input" placeholder="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="input" placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <label className="block text-sm">Booking type<select className="input" value={f.booking_type||"fixed"} onChange={e=>setF({...f,booking_type:e.target.value})}>{["fixed","hourly","event","request"].map(k=><option key={k}>{k}</option>)}</select></label>
        {["hourly","event"].includes(f.booking_type)&&<div className="grid grid-cols-2 gap-2">{["min_hours","max_hours"].map(k=><label key={k}>{k.replace("_"," ")}<input className="input" type="number" min="1" max="72" value={f[k]} onChange={e=>setF({...f,[k]:e.target.value})}/></label>)}</div>}
        {f.booking_type==="request"&&<label>Turnaround days<input className="input" type="number" min="1" max="60" value={f.turnaround_days} onChange={e=>setF({...f,turnaround_days:e.target.value})}/></label>}
        <div className="flex gap-2">
          <input className="input" type="number" min={5} max={480} title="Duration (min)" value={f.duration_min} onChange={(e) => setF({ ...f, duration_min: e.target.value })} />
          <input className="input" type="number" min={0} title="Price (per hour for hourly services)" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
        </div>
        <label className="block text-sm">{f.booking_type==="request"?"Maximum active projects":"Seats / teams available"}
          <input className="input mt-1" type="number" min={1} max={50} required value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} />
        </label>
        <label className="block text-sm">Advance booking (minutes; salon minimum 120)<input className="input" type="number" min="0" max="10080" value={f.lead_minutes ?? 0} onChange={e=>setF({...f,lead_minutes:e.target.value})}/></label>
        <label className="block text-sm">Cancellation notice<select className="input" value={[120,360,720,1440,2880,4320,10080].includes(Number(f.cancellation_minutes))?Number(f.cancellation_minutes):"custom"} onChange={e=>setF({...f,cancellation_minutes:e.target.value==="custom"?180:Number(e.target.value)})}>{[120,360,720,1440,2880,4320,10080].map(n=><option key={n} value={n}>{friendlyDuration(n)} before start</option>)}<option value="custom">Custom notice</option></select></label>
        {![120,360,720,1440,2880,4320,10080].includes(Number(f.cancellation_minutes))&&<label className="block text-sm">Custom notice in minutes<input className="input" type="number" min="120" max="43200" value={f.cancellation_minutes} onChange={e=>setF({...f,cancellation_minutes:e.target.value})}/></label>}
        <p className="text-xs text-slate-500">Applies to both customer and provider cancellations and rescheduling. Existing bookings keep their original policy.</p>
        <label className="block text-sm">Approval response minutes (0 = instant)<input className="input" type="number" min="0" max="10080" value={f.approval_minutes ?? 0} onChange={e=>setF({...f,approval_minutes:e.target.value})}/></label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <button className="btn">{editId ? "Update" : "Add"}</button>
          {editId && <button type="button" className="btn-ghost" onClick={() => { setEditId(null); setF(empty); }}>Cancel</button>}
        </div>
      </form>
      <div className="space-y-2">
        {rows.map((s) => (
          <div key={s.id} className="card flex items-center justify-between">
            <div><b>{s.name}</b><div className="text-sm text-slate-500">{s.duration_min} min · ₹{s.price} · {s.capacity} seats/slot</div></div>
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
    <div className="card max-w-xl space-y-2">
      <p className="text-sm text-slate-500">Weekly working hours. Add several rows for a day to create breaks.</p>
      {rules.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <select className="input w-24" value={r.weekday} onChange={(e) => upd(i, "weekday", +e.target.value)}>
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
    <form onSubmit={save} className="card max-w-md space-y-3">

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
  const [tab, setTab] = useState("Bookings");
  const View = { Bookings, Services, Hours, Profile, Reviews: ProviderReviews, Closures, Calendar: CalendarView }[tab];
  return (
    <div>
      <h1 className="mb-3 text-2xl font-bold">Provider dashboard</h1>
      <div className="mb-4 flex gap-2">
        {tabs.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-lg px-3 py-1.5 text-sm ${tab === t ? "bg-indigo-600 text-white" : "bg-white border"}`}>{t}</button>
        ))}
      </div>
      <Notifications />
      <View />
    </div>
  );
}
