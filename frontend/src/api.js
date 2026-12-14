import axios from "axios";
import {toast} from "./uiFeedback";

const api = axios.create({ baseURL: "/api" });

api.interceptors.request.use((cfg) => {
  if((cfg.method||"get").toLowerCase()==="get"&&!cfg.timeout)cfg.timeout=15000;
  const t = localStorage.getItem("token");
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

function mutationMessage(config,data){
  const url=config?.url||"",method=config?.method?.toLowerCase();
  if(!["post","put","patch","delete"].includes(method)||["/auth/login","/auth/register"].includes(url))return null;
  if(url==="/provider/closures"&&String(config.data||"").includes('"preview":true'))return null;
  if(url==="/auth/me/password")return "Password changed. Sign in again with your new password.";
  if(url==="/auth/me")return "Profile updated.";
  if(url==="/bookings")return data?.status==="pending"?"Booking request sent.":"Booking confirmed.";
  if(/\/cancel$/.test(url))return "Booking cancelled.";
  if(/\/replacement$/.test(url))return "Replacement choice saved.";
  if(/\/reschedule$/.test(url))return "Rescheduling choice saved.";
  if(/\/quote$/.test(url))return "Quote updated.";
  if(/\/status$/.test(url)){try{if(JSON.parse(config.data||"{}").status==="check_in")return "Check-in successful."}catch{}return "Appointment updated.";}
  if(url==="/provider/check-in")return "Check-in successful.";
  if(/\/review(s)?(\/\d+)?$/.test(url))return method==="delete"?"Review removed.":"Review saved.";
  if(url.startsWith("/favourites/"))return method==="delete"?"Removed from saved businesses.":"Business saved.";
  if(url==="/notifications/read")return "Notifications marked as read.";
  if(url.startsWith("/provider/closures"))return method==="delete"?"Closure updated.":"Closure created.";
  if(url.startsWith("/provider/services"))return method==="delete"?"Service removed.":"Service saved.";
  if(url==="/provider/availability")return "Working hours saved.";
  if(url==="/provider/business")return "Business profile saved.";
  return "Changes saved.";
}
api.interceptors.response.use(response=>{
  const message=mutationMessage(response.config,response.data);
  if(message)toast(message);
  return response;
},error=>{
  // A failed operation is never retried automatically. Confirm broader service failure separately.
  if(!axios.isCancel(error)&&error.config&&(!error.response||[500,502,503,504].includes(error.response.status))&&error.response?.headers?.["retry-after"]!=="1"){
    window.dispatchEvent(new Event("smartslot-service-check"));
  }
  const sent=error.config?.headers?.Authorization;
  const current=localStorage.getItem("token");
  if(error.response?.status===401 && current && sent==="Bearer "+current && !["/auth/login","/auth/register"].includes(error.config?.url)){
    localStorage.removeItem("token");
    window.dispatchEvent(new Event("smartslot-session-ended"));
    toast("Your session has ended. Please sign in again.","error");
  }
  else if(!axios.isCancel(error)&&mutationMessage(error.config,{}))toast(errMsg(error),"error");
  return Promise.reject(error);
});

export const errMsg = (e) => e?.response?.data?.error || e?.message || "Something went wrong";
export default api;
