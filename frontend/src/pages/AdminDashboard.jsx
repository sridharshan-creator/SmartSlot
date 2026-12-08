import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import api, { errMsg } from "../api";
import { SchedulingAnalytics } from "../components/Flexible";
import { ReviewPanel } from "../components/Reviews";
import CategorySelect, { useBusinessCategories } from "../components/CategorySelect";

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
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
    try { await api.post(`/admin/${kind}/${id}/active`, { active }); load(); } catch (e) { setError(errMsg(e)); }
  };

  const groupOf = b => categories.includes(b.category) ? b.category : "Legacy / unclassified";
  const groupNames = [...new Set([...categories, ...biz.map(groupOf)])];
  const filtered = biz.filter(b => (!categoryFilter || groupOf(b) === categoryFilter) &&
    [b.name, b.city, b.category].some(v => String(v || "").toLowerCase().includes(search.trim().toLowerCase())));
  const changeCategory = async b => {
    setBusyId(b.id); setError("");
    try {
      await api.put("/admin/businesses/" + b.id + "/category", {category: drafts[b.id]});
      setDrafts(prev => { const next = {...prev}; delete next[b.id]; return next; });
      load();
    } catch (e) { setError(errMsg(e)); } finally { setBusyId(null); }
  };
  if (!stats) return <p>{error || "Loading…"}</p>;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Admin dashboard</h1>
      {error && <p className="text-red-600">{error}</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Users", stats.users], ["Businesses", stats.businesses], ["Bookings", stats.bookings], ["Upcoming/active", stats.confirmed]].map(([k, v]) => (
          <div key={k} className="card"><div className="text-sm text-slate-500">{k}</div><div className="text-2xl font-bold">{v}</div></div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[["Bookings by category", stats.per_category, "category"], ["Bookings created (14 days)", stats.per_day, "date"]].map(([title, data, key]) => (
          <div key={title} className="card h-64">
            <h3 className="mb-2 text-sm font-semibold">{title}</h3>
            <ResponsiveContainer width="100%" height="85%">
              <BarChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey={key} fontSize={12} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#4f46e5" /></BarChart>
            </ResponsiveContainer>
          </div>
        ))}
      </div>
      <SchedulingAnalytics />
      <ReviewPanel endpoint="/admin/reviews" moderate />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Businesses by category</h2>
        {categoryError && <p className="text-red-600">{categoryError}</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {["", ...groupNames].map(c => {
            const count = c ? biz.filter(b => groupOf(b) === c).length : biz.length;
            return <button key={c || "all"} className={"card text-left " + (categoryFilter === c ? "ring-2 ring-indigo-500" : "")} onClick={() => setCategoryFilter(c)}>
              <span className="text-sm text-slate-500">{c === "Clinic" ? "Clinic / Medical" : c || "All businesses"}</span>
              <div className="text-xl font-bold">{count}</div>
            </button>;
          })}
        </div>
        <input className="input" placeholder="Search business name or city..." aria-label="Search businesses" value={search} onChange={e => setSearch(e.target.value)} />
        {groupNames.filter(c => !categoryFilter || c === categoryFilter).map(c => {
          const rows = filtered.filter(b => groupOf(b) === c);
          if (!rows.length) return null;
          return <div key={c} className="space-y-2">
            <h3 className="font-semibold">{c === "Clinic" ? "Clinic / Medical" : c} ({rows.length})</h3>
            {rows.map(b => <div key={b.id} className="card flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1"><b>{b.name}</b><p className="text-sm text-slate-500">{b.city || "Location not set"} · {b.category}</p>
                <span className={"text-xs " + (b.is_active ? "text-green-700" : "text-red-600")}>{b.is_active ? "Active" : "Inactive"}</span></div>
              <div className="flex flex-wrap items-center gap-2">
                <CategorySelect value={drafts[b.id] ?? b.category} categories={categories} onChange={e => setDrafts(prev => ({...prev, [b.id]: e.target.value}))} />
                <button className="btn-ghost" disabled={busyId === b.id || !drafts[b.id] || drafts[b.id] === b.category} onClick={() => changeCategory(b)}>Save category</button>
                <button className="btn-ghost" onClick={() => toggle("businesses", b.id, !b.is_active)}>{b.is_active ? "Deactivate" : "Activate"}</button>
              </div>
            </div>)}
          </div>;
        })}
        {!filtered.length && <p className="text-slate-500">No businesses found in this category.</p>}
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Users</h2>
        <div className="space-y-2">
          {users.map((u) => (
            <div key={u.id} className="card flex items-center justify-between">
              <span>{u.name} <span className="text-sm text-slate-500">{u.email} · {u.role}</span></span>
              {u.role !== "admin" && <button className="btn-ghost" onClick={() => toggle("users", u.id, !u.is_active)}>{u.is_active ? "Disable" : "Enable"}</button>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
