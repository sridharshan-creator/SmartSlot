import LoadingScreen from "../components/LoadingScreen";
import {BookingBento,DateTile} from "../components/WorkspaceDesign";
import {confirmAction} from "../uiFeedback";
import {BookingDetails,ScheduleDetails,StatusLabel} from "../components/BookingDetails";
import { friendlyDuration } from "../components/BookingRules";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { QrCode, FileText, RotateCcw } from "lucide-react";
import {Link} from "react-router-dom";
import {Reports} from "../components/Enhancements";
import api, { errMsg } from "../api";
import { ReviewEditor } from "../components/Reviews";
import { QuoteDecision, Reschedule } from "../components/Flexible";
import ClosureReplacement from "../components/ClosureReplacement";
import { Notifications } from "../components/Scheduling";

const badge = { pending:"bg-amber-100 text-amber-800",quoted:"bg-sky-100 text-sky-800",expired:"bg-slate-100 text-slate-600",rejected:"bg-red-100 text-red-700",no_show:"bg-amber-100 text-amber-800", confirmed: "bg-green-100 text-green-700", cancelled: "bg-slate-200 text-slate-600", completed: "bg-blue-100 text-blue-700" };

export default function MyBookings() {
  const [rows, setRows] = useState([]);
  const [loading,setLoading]=useState(true);
  const [filter,setFilter]=useState("all");
  const [query,setQuery]=useState(""),[status,setStatus]=useState("all"),[sort,setSort]=useState("newest"),[showReports,setShowReports]=useState(false);
  const reduce=useReducedMotion();
  const [qr, setQr] = useState(null);
  const [qrUrl,setQrUrl]=useState(null);
  const [error, setError] = useState("");

  const load = () => api.get("/bookings").then((r) => setRows(r.data)).catch((e) => setError(errMsg(e))).finally(()=>setLoading(false));
  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);

  useEffect(()=>{if(!qr)return;const close=e=>{if(e.key==="Escape")setQr(null)};window.addEventListener("keydown",close);return()=>{window.removeEventListener("keydown",close)}},[qr]);
  useEffect(()=>()=>{if(qrUrl)URL.revokeObjectURL(qrUrl)},[qrUrl]);
  const visible=rows.filter(b=>(filter==="all"||(filter==="active"?["confirmed","pending","quoted"].includes(b.status)||b.replacement_eligible:!["confirmed","pending","quoted"].includes(b.status)&&!b.replacement_eligible))&&(status==="all"||b.status===status)&&[b.id,b.service.name,b.business.name].some(v=>String(v).toLowerCase().includes(query.trim().toLowerCase()))).sort((a,b)=>sort==="oldest"?a.start.localeCompare(b.start):b.start.localeCompare(a.start));
  const cancel = async (id) => {
    if (!(await confirmAction("Cancel this booking? Your reserved time will be released.",{title:"Cancel appointment",confirmLabel:"Cancel booking"}))) return;
    try { await api.post(`/bookings/${id}/cancel`); setError(""); load(); } catch (e) { setError(errMsg(e)); load(); }
  };
  const showQr = async (b) => {
    try {
      const r = await api.get(`/bookings/${b.id}/qr`, { responseType: "blob" });
      const url=URL.createObjectURL(r.data);setQrUrl(url);setQr({url,b});
    } catch (e) { setError(errMsg(e)); }
  };
  const pdf = async (b) => {
    try {
      const r = await api.get(`/bookings/${b.id}/receipt.pdf`, { responseType: "blob" });
      window.open(URL.createObjectURL(r.data), "_blank");
    } catch (e) { setError(errMsg(e)); }
  };

  if(loading)return <LoadingScreen message="Preparing your appointments"/>;
  return (
    <div className="customer-page appointments-page">
      <div className="workspace-heading booking-profile-arrival"><span className="eyebrow">Appointments / Overview</span><h1 className="page-title mb-2">My bookings</h1><p className="text-sm text-slate-500">Manage upcoming appointments and review your booking history.</p></div>
      <Notifications />
      <BookingBento rows={rows} onView={id=>{setFilter("all");setStatus("all");setQuery("");requestAnimationFrame(()=>document.getElementById("booking-"+id)?.scrollIntoView({behavior:reduce?"auto":"smooth",block:"start"}))}}/>
      <div className="booking-export"><button className="btn-ghost" type="button" aria-expanded={showReports} onClick={()=>setShowReports(v=>!v)}>Export booking history</button>{showReports&&<Reports role="customer"/>}</div>
      {error && <p className="mb-2 text-red-600">{error}</p>}
      <div className="card booking-filter-panel"><div className="nav-group w-fit" aria-label="Booking filter">{[["all","All"],["active","Active"],["history","History"]].map(([k,label])=><button key={k} className="nav-pill" aria-pressed={filter===k} onClick={()=>setFilter(k)}>{filter===k&&<motion.span className="nav-indicator" layoutId="booking-filter" transition={reduce?{duration:0}:{type:"spring",duration:.78,bounce:.06}}/>}{label}</button>)}</div>
      <div className="booking-filter-grid"><input className="input" aria-label="Search bookings" placeholder="Business, service or booking ID" value={query} onChange={e=>setQuery(e.target.value)}/><select className="input" aria-label="Booking status" value={status} onChange={e=>setStatus(e.target.value)}>{["all","confirmed","pending","quoted","completed","cancelled","rejected","expired","no_show"].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select><select className="input" aria-label="Sort bookings" value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Latest scheduled first</option><option value="oldest">Earliest scheduled first</option></select></div></div>
      <div className="booking-list" aria-busy={loading}>
        {!loading&&<div key={filter} className="booking-profile-arrival booking-list-inner">
        {visible.map((b) => (
          <div key={b.id} id={"booking-"+b.id} className="booking-motion-row"><div className="card booking-tile flex flex-wrap items-center justify-between">
            <div className="booking-card-information">
              <div className="booking-title-layout"><DateTile value={b.booking_type==="request"?b.end:b.start}/><div className="booking-title-copy"><h2 className="booking-service-title">{b.service.name}</h2><p className="booking-context">{b.business.name}</p><p className="text-xs text-slate-500">Booking #{b.id} · {b.booking_type||"fixed"}</p></div><StatusLabel status={b.status}/></div>
              <BookingDetails booking={b}/>
              {b.last_minute&&<p className="key-deadline"><strong>Reopened booking</strong><span>2-hour cancellation notice</span></p>}
            </div>
            <div className="booking-actions">
              {["completed","cancelled","expired","rejected","no_show"].includes(b.status)&&<Link className="btn-ghost" to={"/business/"+b.business.id+"?service="+b.service.id}><RotateCcw size={14}/> Book again</Link>}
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
          </div></div>
        ))}
        {!visible.length && <div className="card py-8 text-center text-slate-500">{rows.length?"No bookings in this view.":"No bookings yet."}</div>}
        </div>}
        {loading&&<div className="card space-y-3"><div className="skeleton h-5 w-1/2"/><div className="skeleton h-4 w-2/3"/><div className="skeleton h-10 w-full"/></div>}
      </div>
      <AnimatePresence onExitComplete={()=>{if(!qr)setQrUrl(null)}}>{qr && (
        <motion.div className="app-sheet-overlay" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduce?0:.52,ease:[.22,.75,.18,1]}} onClick={() => setQr(null)}>
          <motion.div role="dialog" aria-modal="true" aria-label="Booking QR pass" className="app-sheet text-center" initial={reduce?false:{y:64,scale:.985,opacity:.45}} animate={{y:0,scale:1,opacity:1}} exit={reduce?{opacity:1}:{y:42,scale:.99,opacity:0}} transition={reduce?{duration:0}:{duration:1.05,ease:[.22,.75,.18,1]}} onClick={(e) => e.stopPropagation()}><div className="sheet-handle"/><h2 className="section-title mb-3">Your booking pass</h2>
            <p className="text-xs break-all">Check-in code: SMARTSLOT:{qr.b.code}</p>
            <img src={qr.url} alt="QR pass" className="mx-auto w-56" />
            <h3 className="booking-service-title mt-3">{qr.b.service.name}</h3><ScheduleDetails start={qr.b.start} end={qr.b.end}/>
            <button className="btn mt-3" onClick={() => setQr(null)}>Close</button>
          </motion.div>
        </motion.div>
      )}</AnimatePresence>
    </div>
  );
}
