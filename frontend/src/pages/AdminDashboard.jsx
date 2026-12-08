import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import api, { errMsg } from "../api";
import { ReviewPanel } from "../components/Reviews";

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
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
      <ReviewPanel endpoint="/admin/reviews" moderate />
      <section>
        <h2 className="mb-2 font-semibold">Businesses</h2>
        <div className="space-y-2">
          {biz.map((b) => (
            <div key={b.id} className="card flex items-center justify-between">
              <span>{b.name} <span className="text-sm text-slate-500">({b.category})</span></span>
              <button className="btn-ghost" onClick={() => toggle("businesses", b.id, !b.is_active)}>{b.is_active ? "Deactivate" : "Activate"}</button>
            </div>
          ))}
        </div>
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
