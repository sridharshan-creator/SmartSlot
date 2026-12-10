import {CalendarDays,Clock,IndianRupee} from "lucide-react";
import {friendlyDuration} from "./BookingRules";

// SmartSlot uses server-local wall-clock times. Display the supplied value without UTC conversion.
function asDate(value){if(!value)return null;const d=new Date(String(value).replace(" ","T"));return Number.isNaN(d.getTime())?null:d}
export function dateLabel(value){const d=asDate(value);return d?d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric"}):"—"}
export function timeLabel(value){const d=asDate(value);return d?d.toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit",hour12:true}):"—"}
export function dateTimeLabel(value){return value?dateLabel(value)+" · "+timeLabel(value):"—"}
export function money(value){return "₹"+Number(value??0).toLocaleString("en-IN",{maximumFractionDigits:2})}
export function addMinutes(value,minutes){const d=asDate(value);if(!d)return "";d.setMinutes(d.getMinutes()+minutes);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
export function StatusLabel({status}){return <span className="booking-status" data-status={status}>{({no_show:"No-show",quoted:"Quote ready",pending:"Awaiting approval"})[status]||String(status||"").replaceAll("_"," ")}</span>}
export function Detail({label,children,icon:Icon}){return <div className="key-detail"><span className="key-detail-label">{Icon&&<Icon size={14} aria-hidden="true"/>}{label}</span><strong className="key-detail-value">{children}</strong></div>}
export function ScheduleDetails({start,end,project=false,estimated=false,price,priceLabel="Booking value"}){
 const same=String(start||"").slice(0,10)===String(end||"").slice(0,10);
 return <div className="key-details">
 {project?<><Detail label="Request submitted" icon={CalendarDays}>{dateTimeLabel(start)}</Detail><Detail label={estimated?"Estimated delivery":"Delivery deadline"} icon={Clock}>{dateTimeLabel(end)}</Detail></>:<><Detail label={same?"Appointment date":"Start date"} icon={CalendarDays}>{dateLabel(start)}</Detail><Detail label={same?"Appointment time":"Start time"} icon={Clock}>{timeLabel(start)}{same&&end&&" – "+timeLabel(end)}</Detail>{!same&&end&&<Detail label="End date & time" icon={CalendarDays}>{dateTimeLabel(end)}</Detail>}</>}
 {price!=null&&<Detail label={priceLabel} icon={IndianRupee}>{money(price)}</Detail>}
 </div>
}
export function Deadline({label,value,children}){return value?<p className="key-deadline"><span>{label}</span><strong>{dateTimeLabel(value)}</strong>{children&&<small>{children}</small>}</p>:null}
export function BookingDetails({booking:b}){
 const project=b.booking_type==="request",quote=["request","event"].includes(b.booking_type),awaiting=quote&&b.status==="pending";
 return <div className="booking-key-content">
 <ScheduleDetails start={b.start} end={b.end} project={project} estimated={project&&b.status==="pending"} price={b.total_price??b.service.price} priceLabel={awaiting?"Estimated starting price":b.status==="quoted"?"Quoted price":"Booking value"}/>
 {["pending","quoted"].includes(b.status)&&<Deadline label={b.status==="quoted"?"Accept or decline by":"Provider response due"} value={b.response_deadline}/>}
 {b.status==="confirmed"&&!project&&<Deadline label="Cancel or reschedule by" value={b.cancellation_deadline}>{friendlyDuration(b.cancellation_minutes??120)} before start</Deadline>}
 {b.checked_in_at&&<p className="text-sm">Checked in: <strong className="key-emphasis">{dateTimeLabel(b.checked_in_at)}</strong></p>}
 {b.notes&&<p className="text-sm"><strong>Requirements:</strong> {b.notes}</p>}
 {b.status_reason&&<p className="key-deadline"><span>Status reason</span><strong>{b.status_reason}</strong></p>}
 </div>
}
