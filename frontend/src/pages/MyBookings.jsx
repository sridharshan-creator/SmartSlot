import { friendlyDuration } from "../components/BookingRules";
import { useEffect, useState } from "react";
import { QrCode, FileText } from "lucide-react";
import api, { errMsg } from "../api";
import { ReviewEditor } from "../components/Reviews";
import { QuoteDecision, Reschedule } from "../components/Flexible";
import ClosureReplacement from "../components/ClosureReplacement";
import { Notifications } from "../components/Scheduling";

const badge = { confirmed: "bg-green-100 text-green-700", cancelled: "bg-slate-200 text-slate-600", completed: "bg-blue-100 text-blue-700" };

export default function MyBookings() {
  const [rows, setRows] = useState([]);
  const [qr, setQr] = useState(null);
  const [error, setError] = useState("");

  const load = () => api.get("/bookings").then((r) => setRows(r.data)).catch((e) => setError(errMsg(e)));
  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);

  const cancel = async (id) => {
    if (!confirm("Cancel this booking?")) return;
    try { await api.post(`/bookings/${id}/cancel`); setError(""); load(); } catch (e) { setError(errMsg(e)); load(); }
  };
  const showQr = async (b) => {
    try {
      const r = await api.get(`/bookings/${b.id}/qr`, { responseType: "blob" });
      setQr({ url: URL.createObjectURL(r.data), b });
    } catch (e) { setError(errMsg(e)); }
  };
  const pdf = async (b) => {
    try {
      const r = await api.get(`/bookings/${b.id}/receipt.pdf`, { responseType: "blob" });
      window.open(URL.createObjectURL(r.data), "_blank");
    } catch (e) { setError(errMsg(e)); }
  };

  return (
    <div>
      <h1 className="mb-3 text-2xl font-bold">My bookings</h1>
      <Notifications />
      {error && <p className="mb-2 text-red-600">{error}</p>}
      <div className="space-y-3">
        {rows.map((b) => (
          <div key={b.id} className="card flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold">{b.service.name} <span className="font-normal text-slate-500">at {b.business.name}</span></div>
              <div className="text-sm text-slate-500">Booking #{b.id} · {b.booking_type||"fixed"} · ₹{b.total_price ?? b.service.price}</div>
              <div className="text-sm">Start: {b.start} · {b.booking_type==="request"?"Delivery":"End"}: {b.end}</div>
              {b.notes&&<p className="text-sm">Requirements: {b.notes}</p>}
              {b.checked_in_at&&<p className="text-xs text-green-700">Checked in: {b.checked_in_at.replace("T"," ").slice(0,16)}</p>}
              {b.status==="confirmed"&&b.cancellation_deadline&&<p className="text-xs text-slate-500">Cancel or change your booking by {b.cancellation_deadline.replace("T"," ").slice(0,16)} ({friendlyDuration(b.cancellation_minutes??120)} before start).</p>}
              {b.last_minute&&<p className="text-xs text-indigo-700">Reopened booking · 2-hour cancellation notice</p>}
              {b.status_reason && <p className="text-sm">{b.status_reason}</p>}
              {b.status === "pending" && <p className="text-sm">Awaiting approval until {b.response_deadline?.replace("T"," ").slice(0,16)}</p>}
              <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs ${badge[b.status]}`}>{b.status}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {b.status === "confirmed" && b.booking_type!=="request" && <button className="btn-ghost" onClick={() => showQr(b)}><QrCode size={14} /> QR pass</button>}
              {["confirmed","completed"].includes(b.status) && <button className="btn-ghost" onClick={() => pdf(b)}><FileText size={14} /> PDF</button>}
              {["confirmed","pending","quoted"].includes(b.status) && <button className="btn-ghost text-red-600 disabled:opacity-40 disabled:cursor-not-allowed" disabled={!b.can_customer_cancel} onClick={() => cancel(b.id)}>Cancel</button>}
              {b.status === "confirmed" && !b.can_customer_cancel && <p className="w-full text-xs text-slate-500">Cancellation closes {friendlyDuration(b.cancellation_minutes??120)} before the appointment.</p>}
            </div>
            {b.replacement_eligible&&<ClosureReplacement booking={b} onChange={load}/>}
            {b.replacement_booking_id&&<p className="w-full text-sm text-indigo-700">Replacement booking #{b.replacement_booking_id} created.</p>}
            {b.status === "quoted" && <QuoteDecision booking={b} onChange={load}/>}
            {b.status === "confirmed" && b.booking_type!=="request" && <Reschedule booking={b} onChange={load}/>}
            {b.status === "completed" && <ReviewEditor booking={b} onChange={load} />}
          </div>
        ))}
        {!rows.length && <p className="text-slate-500">No bookings yet.</p>}
      </div>
      {qr && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/50" onClick={() => setQr(null)}>
          <div className="card text-center" onClick={(e) => e.stopPropagation()}>
            <p className="text-xs break-all">Check-in code: SMARTSLOT:{qr.b.code}</p>
            <img src={qr.url} alt="QR pass" className="mx-auto w-56" />
            <p className="mt-2 text-sm">{qr.b.service.name} · {qr.b.start}</p>
            <button className="btn mt-3" onClick={() => setQr(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
