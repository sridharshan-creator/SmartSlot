import {AuthIntro} from "../components/WorkspaceDesign";
import { CalendarCheck, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { errMsg } from "../api";
import { useAuth } from "../AuthContext";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy,setBusy]=useState(false),[visible,setVisible]=useState(false);

  const submit = async (e) => {
    e.preventDefault();if(busy)return;setBusy(true);setError("");
    try {
      const { data } = await api.post("/auth/login", f);
      login(data);
      nav({ customer: "/my-bookings", provider: "/provider", admin: "/admin" }[data.user.role]);
    } catch (err) { setError(errMsg(err)); } finally {setBusy(false)}
  };

  return (
    <div className="auth-workspace"><AuthIntro/><form onSubmit={submit} className="card auth-card editorial-auth space-y-4">
      <div className="brand-mark"><CalendarCheck size={20}/></div><h1 className="page-title">Welcome back</h1><p className="text-sm text-slate-500">Sign in to manage your bookings and services.</p>
      <label>Email address<input className="input" type="email" autoComplete="email" placeholder="you@example.com" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label>Password<div className="relative"><input className="input pr-12" type={visible?"text":"password"} autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })}/><button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" aria-label={visible?"Hide password":"Show password"} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn w-full" disabled={busy}>{busy?"Signing in…":"Sign in"}</button>
      <p className="text-sm">No account? <Link className="text-indigo-600" to="/register">Sign up</Link></p>
    </form></div>
  );
}
