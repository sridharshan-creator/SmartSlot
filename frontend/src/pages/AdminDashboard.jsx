import {confirmAction} from "../uiFeedback";
import { motion, useReducedMotion } from "framer-motion";
import { Users, Store, CalendarDays, CalendarCheck, LayoutDashboard } from "lucide-react";
import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import api, { errMsg } from "../api";
import {Reports} from "../components/Enhancements";
import { SchedulingAnalytics } from "../components/Flexible";
import { ReviewPanel } from "../components/Reviews";
import CategorySelect, { useBusinessCategories } from "../components/CategorySelect";

export default function AdminDashboard() {
  const reduce=useReducedMotion();
  const [stats, setStats] = useState(null);
  const [tab,setTab]=useState("Overview");
  const [expanded,setExpanded]=useState({});
  const [customerSearch,setCustomerSearch]=useState("");
  const { categories, error: categoryError } = useBusinessCategories();
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [users, setUsers] = useState([]);
  const [biz, setBiz] = useState([]);
  const [error, setError] = useState("");

  const load = () => {
    Promise.all([api.get("/admin/stats"), api.get("/admin/users"), api.get("/admin/businesses")])
      .then(([s, u, b]) => { setStats(s.data); setUsers(u.data); setBiz(b.data); })
      .catch((e) => setError(errMsg(e)));
  };
  useEffect(load, []);

  const toggle = async (kind, id, active) => {
    if(!(await confirmAction(active?"Enable this account or business?":"Disable this account or business?",{title:active?"Enable access":"Disable access",confirmLabel:active?"Enable":"Disable"})))return;
    try { await api.post(`/admin/${kind}/${id}/active`, { active }); load(); } catch (e) { setError(errMsg(e)); }
  };

  const groupOf = b => categories.includes(b.category) ? b.category : "Legacy / unclassified";
  const groupNames = [...new Set([...categories, ...biz.map(groupOf)])];
  const filtered = biz.filter(b => (!categoryFilter || groupOf(b) === categoryFilter) &&
    [b.name, b.city, b.category,b.owner?.name,b.owner?.email,...(b.services||[]).map(s=>s.name)].some(v => String(v || "").toLowerCase().includes(search.trim().toLowerCase())));
  const changeCategory = async b => {
    setBusyId(b.id); setError("");
    try {
      await api.put("/admin/businesses/" + b.id + "/category", {category: drafts[b.id]});
      setDrafts(prev => { const next = {...prev}; delete next[b.id]; return next; });
      load();
    } catch (e) { setError(errMsg(e)); } finally { setBusyId(null); }
  };
  if (!stats) return error?<p role="alert">{error}</p>:<div className="card space-y-4" role="status" aria-label="Loading dashboard"><div className="skeleton h-8 w-1/2"/><div className="skeleton h-24 w-full"/><div className="skeleton h-40 w-full"/></div>;
  return (
    <div className="workspace-page space-y-6">
      <section className="discovery-panel workspace-hero"><span className="eyebrow">Management / Overview</span><h1 className="page-title">Admin dashboard</h1><p className="mt-2 text-sm text-slate-600">Monitor platform activity and manage providers and customers.</p></section>
      {error && <p className="text-red-600">{error}</p>}
      <nav className="provider-tabs" aria-label="Admin dashboard sections">{["Overview","Providers","Customers","Reports"].map(t=><button key={t} className="nav-pill" aria-pressed={tab===t} onClick={()=>setTab(t)}>{tab===t&&<motion.span className="nav-indicator" layoutId="admin-tab" transition={{type:reduce?"tween":"spring",duration:reduce?0:.38,bounce:.12}}/>}{t==="Overview"?<LayoutDashboard size={17}/>:t==="Providers"?<Store size={17}/>:<Users size={17}/>} {t}{t==="Providers"?" ("+biz.length+")":t==="Customers"?" ("+users.filter(u=>u.role==="customer").length+")":""}</button>)}</nav>
      <div key={tab} className="space-y-5 sync-arrival">{tab==="Reports"&&<Reports role="admin"/>}{tab==="Overview"&&<><div className="metric-bento grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Customers", users.filter(u=>u.role==="customer").length,Users], ["Providers", stats.businesses,Store], ["Bookings", stats.bookings,CalendarDays], ["Upcoming/active", stats.confirmed,CalendarCheck]].map(([k, v,Icon]) => (
          <div key={k} className="card admin-metric"><div className="flex items-center justify-between gap-2 text-sm text-slate-600">{k}<Icon size={20} className="text-indigo-600"/></div><div className="text-3xl font-bold text-indigo-800 tabular-nums">{v}</div></div>
        ))}
      </div>
      <div className="chart-bento grid gap-4 md:grid-cols-2">
        {[["Bookings by category", stats.per_category, "category"], ["Bookings created (14 days)", stats.per_day, "date"]].map(([title, data, key]) => (
          <div key={title} className="card h-64">
            <h3 className="mb-2 text-sm font-semibold">{title}</h3>
            <ResponsiveContainer width="100%" height="85%">
              <BarChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={key} fontSize={12} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="var(--accent)" radius={[5,5,0,0]} isAnimationActive={!reduce} animationDuration={480} /></BarChart>
            </ResponsiveContainer>
          </div>
        ))}
      </div>
      <SchedulingAnalytics />
      <ReviewPanel endpoint="/admin/reviews" moderate />
      </>}
      {tab==="Providers"&&<section className="space-y-3">
        <h2 className="text-lg font-semibold">Businesses by category</h2>
        {categoryError && <p className="text-red-600">{categoryError}</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {["", ...groupNames].map(c => {
            const count = c ? biz.filter(b => groupOf(b) === c).length : biz.length;
            return <button key={c || "all"} className="card admin-category" aria-pressed={categoryFilter===c} onClick={() => setCategoryFilter(c)}>
              <span className="text-sm text-slate-500">{c === "Clinic" ? "Clinic / Medical" : c || "All businesses"}</span>
              <div className="text-xl font-bold">{count}</div>
            </button>;
          })}
        </div>
        <input className="input" placeholder="Search business, owner, email or service..." aria-label="Search businesses" value={search} onChange={e => setSearch(e.target.value)} />
        {groupNames.filter(c => !categoryFilter || c === categoryFilter).map(c => {
          const rows = filtered.filter(b => groupOf(b) === c);
          if (!rows.length) return null;
          return <div key={c} className="space-y-2">
            <h3 className="font-semibold">{c === "Clinic" ? "Clinic / Medical" : c} ({rows.length})</h3>
            {rows.map(b => <div key={b.id} className="card provider-row">
              <div className="flex-1"><b>{b.name}</b><p className="text-sm text-slate-500">{b.city || "Location not set"} · {b.category}</p>
                <p className="text-sm">Owner: {b.owner?.name} · {b.owner?.email}</p><p className="text-xs">Account: {b.owner?.is_active?"Active":"Disabled"} · {b.services?.length||0} services</p><span className={"text-xs " + (b.is_active ? "text-green-700" : "text-red-600")}>{b.is_active ? "Active" : "Inactive"}</span></div>
              <div className="flex flex-wrap items-center gap-2">
                {b.owner&&<button className="btn-ghost" onClick={()=>toggle("users",b.owner.id,!b.owner.is_active)}>{b.owner.is_active?"Disable owner":"Enable owner"}</button>}
                <button className="btn-ghost" onClick={()=>setExpanded(prev=>({...prev,[b.id]:!prev[b.id]}))}>{expanded[b.id]?"Hide services":"View services"}</button>
                <CategorySelect value={drafts[b.id] ?? b.category} categories={categories} onChange={e => setDrafts(prev => ({...prev, [b.id]: e.target.value}))} />
                <button className="btn-ghost" disabled={busyId === b.id || !drafts[b.id] || drafts[b.id] === b.category} onClick={() => changeCategory(b)}>Save category</button>
                <button className="btn-ghost" onClick={() => toggle("businesses", b.id, !b.is_active)}>{b.is_active ? "Deactivate" : "Activate"}</button>
              </div>
              {expanded[b.id]&&<div className="w-full overflow-x-auto border-t pt-3"><table className="w-full text-sm admin-table"><thead><tr>{["Service ID","Service","Booking type","Price (₹)","Duration / limits","Capacity","Advance / approval","Cancellation notice","Status"].map(h=><th className="p-2 text-left" key={h}>{h}</th>)}</tr></thead><tbody>{(b.services||[]).map(s=><tr className="border-t" key={s.id}>{[s.id,s.name,s.booking_type,s.price+(s.booking_type==="hourly"?"/hr":""),s.booking_type==="hourly"?s.min_hours+"–"+s.max_hours+" hrs":s.booking_type==="event"?"Up to "+s.max_hours+" hrs":s.booking_type==="request"?s.turnaround_days+" days":s.duration_min+" min",s.capacity,s.lead_minutes+" min / "+(s.approval_minutes?s.approval_minutes+" min":"instant"),(s.cancellation_minutes??120)/60+" hrs",s.active?"Active":"Inactive"].map((v,i)=><td key={i} className={"p-2 "+([1,3,4,5,6,7,8].includes(i)?"key-emphasis":"")}>{v}</td>)}</tr>)}</tbody></table>{!b.services?.length&&<p>No services</p>}</div>}
            </div>)}
          </div>;
        })}
        {!filtered.length && <p className="text-slate-500">No businesses found in this category.</p>}
      </section>}
      {tab==="Customers"&&<section>
        <h2 className="mb-2 font-semibold">Customers</h2><input className="input mb-3" placeholder="Search customer name or email" value={customerSearch} onChange={e=>setCustomerSearch(e.target.value)}/>
        <div className="space-y-2">
          {users.filter(u=>u.role==="customer"&&[u.name,u.email].some(v=>v.toLowerCase().includes(customerSearch.toLowerCase()))).map((u) => (
            <div key={u.id} className="card provider-row">
              <span>{u.name} <span className="text-sm text-slate-500">{u.email} · {u.role}</span></span>
              {u.role !== "admin" && <button className="btn-ghost" onClick={() => toggle("users", u.id, !u.is_active)}>{u.is_active ? "Disable" : "Enable"}</button>}
            </div>
          ))}
        </div>
      </section>}</div>
    </div>
  );
}
