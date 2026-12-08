import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { errMsg } from "../api";
import { useAuth } from "../AuthContext";
import CategorySelect, { useBusinessCategories } from "../components/CategorySelect";

export default function Register() {
  const { login } = useAuth();
  const { categories, error: categoryError } = useBusinessCategories();
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", email: "", password: "", role: "customer" });
  const [b, setB] = useState({ name: "", category: "", city: "", phone: "", description: "" });
  const [error, setError] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setBiz = (k) => (e) => setB({ ...b, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post("/auth/register", { ...f, business: f.role === "provider" ? b : undefined });
      login(data);
      nav(f.role === "provider" ? "/provider" : "/");
    } catch (err) { setError(errMsg(err)); }
  };

  return (
    <form onSubmit={submit} className="card mx-auto mt-8 max-w-md space-y-3">
      <h1 className="text-xl font-bold">Create account</h1>
      <div className="flex gap-2">
        {["customer", "provider"].map((r) => (
          <button type="button" key={r} onClick={() => setF({ ...f, role: r })}
            className={`flex-1 rounded-lg border px-3 py-2 text-sm ${f.role === r ? "border-indigo-600 bg-indigo-50" : ""}`}>
            {r === "customer" ? "I want to book" : "I offer services"}
          </button>
        ))}
      </div>
      <input className="input" placeholder="Your name" required value={f.name} onChange={set("name")} />
      <input className="input" type="email" placeholder="Email" required value={f.email} onChange={set("email")} />
      <input className="input" type="password" minLength={8} placeholder="Password (min 8 characters)" required value={f.password} onChange={set("password")} />
      {f.role === "provider" && (
        <div className="space-y-3 border-t pt-3">
          <input className="input" placeholder="Business name" required value={b.name} onChange={setBiz("name")} />
          <CategorySelect value={b.category} onChange={setBiz("category")} categories={categories} error={categoryError} />
          <input className="input" placeholder="City" value={b.city} onChange={setBiz("city")} />
          <input className="input" placeholder="Phone" value={b.phone} onChange={setBiz("phone")} />
          <textarea className="input" placeholder="Short description" value={b.description} onChange={setBiz("description")} />
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn w-full" disabled={f.role === "provider" && (!categories.length || !b.category)}>Sign up</button>
    </form>
  );
}
