import { createContext, useContext, useEffect, useState } from "react";
import api from "./api";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem("token"));

  useEffect(() => {
    let active=true;
    const ended=()=>{if(active){setUser(null);setLoading(false)}};
    const storage=e=>{if(e.key==="token"&&!e.newValue)ended()};
    window.addEventListener("smartslot-session-ended",ended);
    window.addEventListener("storage",storage);
    const token=localStorage.getItem("token");
    if(token)api.get("/auth/me")
      .then(r=>{if(active&&localStorage.getItem("token")===token)setUser(r.data.user)})
      .catch(()=>{})
      .finally(()=>{if(active)setLoading(false)});
    return()=>{active=false;window.removeEventListener("smartslot-session-ended",ended);window.removeEventListener("storage",storage)};
  }, []);

  const login = (data) => { localStorage.setItem("token", data.token); setUser(data.user); };
  const logout = () => { localStorage.removeItem("token"); setUser(null); };

  return <Ctx.Provider value={{ user, loading, login, logout, updateUser: setUser }}>{children}</Ctx.Provider>;
}
