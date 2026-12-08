import { useEffect, useState } from "react";
import api, { errMsg } from "../api";

export function useBusinessCategories() {
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.get("/business-categories").then(r => { if (active) setCategories(r.data); })
      .catch(e => { if (active) setError(errMsg(e)); });
    return () => { active = false; };
  }, []);
  return { categories, error };
}

export default function CategorySelect({ value, onChange, categories, error, required = true }) {
  return <div className="space-y-1">
    <select className="input" aria-label="Business category" value={value || ""} onChange={onChange} required={required} disabled={!categories.length}>
      <option value="">Select business category</option>
      {value && !categories.includes(value) && <option value={value} disabled>{value} (legacy category)</option>}
      {categories.map(c => <option key={c} value={c}>{c === "Clinic" ? "Clinic / Medical" : c}</option>)}
    </select>
    {error && <p className="text-xs text-red-600">{error}</p>}
  </div>;
}
