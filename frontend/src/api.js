import axios from "axios";

const api = axios.create({ baseURL: "/api" });

api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem("token");
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

api.interceptors.response.use(response=>response,error=>{
  const sent=error.config?.headers?.Authorization;
  const current=localStorage.getItem("token");
  if(error.response?.status===401 && current && sent==="Bearer "+current && !["/auth/login","/auth/register"].includes(error.config?.url)){
    localStorage.removeItem("token");
    window.dispatchEvent(new Event("smartslot-session-ended"));
  }
  return Promise.reject(error);
});

export const errMsg = (e) => e?.response?.data?.error || e?.message || "Something went wrong";
export default api;
