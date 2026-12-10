import {AuthIntro} from "../components/WorkspaceDesign";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { errMsg } from "../api";
import { useAuth } from "../AuthContext";
import CategorySelect, { useBusinessCategories } from "../components/CategorySelect";

export default function Register() {
  const { login } = useAuth();
  const reduce=useReducedMotion();
  const { categories, error: categoryError } = useBusinessCategories();
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", email: "", password: "", role: "customer" });
  const [b, setB] = useState({ name: "", category: "", city: "", phone: "", description: "" });
  const [error, setError] = useState("");
  const [busy,setBusy]=useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setBiz = (k) => (e) => setB({ ...b, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();if(busy)return;setBusy(true);setError("");
    try {
      const { data } = await api.post("/auth/register", { ...f, business: f.role === "provider" ? b : undefined });
      login(data);
      nav(f.role === "provider" ? "/provider" : "/");
    } catch (err) { setError(errMsg(err)); } finally {setBusy(false)}
  };

  return (
    <div className="auth-workspace"><AuthIntro/><form onSubmit={submit} className="card auth-card editorial-auth space-y-4">
      <h1 className="page-title">Create your account</h1><p className="text-sm text-slate-500">Choose how you want to use SmartSlot.</p>
      <div className="nav-group">
        {["customer", "provider"].map((r) => (
          <button type="button" key={r} onClick={() => setF({ ...f, role: r })}
            className="nav-pill flex-1 justify-center" aria-pressed={f.role===r}>{f.role===r&&<motion.span className="nav-indicator" layoutId="registration-role" transition={reduce?{duration:0}:{type:"spring",duration:.78,bounce:.06}}/>}
            {r === "customer" ? "I want to book" : "I offer services"}
          </button>
        ))}
      </div>
      <label>Full name<input className="input" autoComplete="name" required value={f.name} onChange={set("name")} /></label>
      <label>Email address<input className="input" type="email" autoComplete="email" required value={f.email} onChange={set("email")} /></label>
      <label>Password<input className="input" type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" required value={f.password} onChange={set("password")} /></label>
      <AnimatePresence initial={false}>{f.role === "provider" && (
        <motion.div className="space-y-3 border-t pt-3 overflow-hidden" initial={reduce?false:{height:0,opacity:0}} animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}} transition={{duration:reduce?0:.72,ease:[.22,.75,.18,1]}}><h2 className="section-title">Business details</h2>
          <input className="input" placeholder="Business name" required value={b.name} onChange={setBiz("name")} />
          <CategorySelect value={b.category} onChange={setBiz("category")} categories={categories} error={categoryError} />
          <input className="input" placeholder="City" value={b.city} onChange={setBiz("city")} />
          <input className="input" placeholder="Phone" value={b.phone} onChange={setBiz("phone")} />
          <textarea className="input" placeholder="Short description" value={b.description} onChange={setBiz("description")} />
        </motion.div>
      )}</AnimatePresence>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn w-full" disabled={busy||(f.role === "provider" && (!categories.length || !b.category))}>{busy?"Creating account…":"Create account"}</button><p className="text-sm text-slate-500">Already registered? <Link className="text-indigo-600 font-semibold" to="/login">Sign in</Link></p>
    </form></div>
  );
}
