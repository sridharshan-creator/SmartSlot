import {confirmAction} from "../uiFeedback";
import { useEffect, useState } from "react";
import api, { errMsg } from "../api";

export function RatingSummary({ data }) {
  if (!data.review_count) return <p className="my-2 text-sm text-slate-500">No reviews yet</p>;
  return <div className="my-2 flex flex-wrap items-center gap-2 text-sm">
    <span className="font-semibold text-amber-600">★ {Number(data.average_rating).toFixed(1)}/5</span>
    <span className="text-slate-500">({data.review_count} reviews)</span>
    <span className="rounded bg-green-50 px-2 py-1 text-green-700">{data.positive_percentage}% positive</span>
  </div>;
}

export function ReviewEditor({ booking, onChange }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const url = "/bookings/" + booking.id + "/review";
  const start = () => { setRating(booking.review?.rating || 0); setComment(booking.review?.comment || ""); setError(""); setOpen(true); };
  const save = async e => {
    e.preventDefault(); setBusy(true); setError("");
    try { await api[booking.review ? "put" : "post"](url, {rating, comment}); setOpen(false); await onChange(); }
    catch(e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!(await confirmAction("Delete your review?",{title:"Delete review",confirmLabel:"Delete"}))) return;
    setBusy(true); setError("");
    try { await api.delete(url); setOpen(false); await onChange(); }
    catch(e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  return <div className="w-full border-t pt-3">
    {booking.review && <div className="mb-2 text-sm"><span className="text-amber-600">{"★".repeat(booking.review.rating)}</span> · {booking.review.comment}</div>}
    {!open && <div className="flex gap-2">
      <button className="btn-ghost" disabled={busy} onClick={start}>{booking.review ? "Edit review" : "Write a review"}</button>
      {booking.review && <button className="btn-ghost text-red-600" disabled={busy} onClick={remove}>Delete review</button>}
    </div>}
    {open && <form onSubmit={save} className="space-y-2">
      <p className="font-medium">Rate your completed appointment</p>
      <div className="flex gap-2" role="group" aria-label="Star rating">
        {[1,2,3,4,5].map(n => <button key={n} type="button" aria-label={n + " stars"} aria-pressed={rating === n} onClick={() => setRating(n)} className={"text-3xl " + (n <= rating ? "text-amber-500" : "text-slate-300")}>★</button>)}
      </div>
      <textarea className="input" aria-label="Review comment" placeholder="Share your experience (optional)" maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} />
      <div className="flex gap-2"><button className="btn" disabled={busy || !rating}>Save review</button><button type="button" className="btn-ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</button></div>
    </form>}
    {error && <p className="text-sm text-red-600">{error}</p>}
  </div>;
}

export function ReviewPanel({ endpoint, moderate = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const load = () => api.get(endpoint).then(r => {setData(r.data); setError("");}).catch(e => setError(errMsg(e)));
  useEffect(() => { setData(null); load(); }, [endpoint]);
  const remove = async id => {
    if (!(await confirmAction("Remove this review from SmartSlot?",{title:"Remove review",confirmLabel:"Remove"}))) return;
    try { await api.delete("/admin/reviews/" + id); await load(); } catch(e) {setError(errMsg(e));}
  };
  const rows = Array.isArray(data) ? data : data?.reviews || [];
  return <section className="card my-4 space-y-3">
    <h2 className="font-semibold">{moderate ? "Review moderation" : "Verified customer reviews"}</h2>
    {data && !Array.isArray(data) && <RatingSummary data={data} />}
    {error && <p className="text-red-600">{error}</p>}
    {!data && !error && <p>Loading reviews…</p>}
    {data && !rows.length && <p className="text-sm text-slate-500">No reviews yet.</p>}
    {rows.map(r => <article key={r.id} className="border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b>{r.customer_name}</b><span className="text-amber-600" aria-label={r.rating + " out of 5 stars"}>{"★".repeat(r.rating)}{"☆".repeat(5-r.rating)}</span>
      </div>
      <p className="text-xs text-slate-500">{r.business_name} · {r.service_name} · {r.created_at.slice(0,10)} · Verified appointment</p>
      <p className="whitespace-pre-wrap break-words text-sm">{r.comment}</p>
      {moderate && <button className="btn-ghost text-red-600" onClick={() => remove(r.id)}>Remove review</button>}
    </article>)}
  </section>;
}
