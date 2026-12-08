import { Link, useNavigate } from "react-router-dom";
import { CalendarCheck, UserRound } from "lucide-react";
import { useAuth } from "../AuthContext";

export default function Navbar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const home = { customer: "/my-bookings", provider: "/provider", admin: "/admin" }[user?.role];
  return (
    <header className="border-b bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 p-4">
        <Link to="/" className="flex items-center gap-2 text-lg font-bold text-indigo-600">
          <CalendarCheck size={22} /> SmartSlot
        </Link>
        <nav className="flex flex-wrap items-center gap-3 text-sm">
          {user ? (
            <>
              <Link to={home} className="hover:underline">{user.role === "customer" ? "My bookings" : "Dashboard"}</Link>
              <span className="text-slate-400">|</span>
              <Link to="/profile" className="flex items-center gap-1 hover:underline"><UserRound size={16}/> My Profile · {user.name}</Link>
              <button className="btn-ghost" onClick={() => { logout(); nav("/"); }}>Logout</button>
            </>
          ) : (
            <>
              <Link to="/login" className="hover:underline">Login</Link>
              <Link to="/register" className="btn">Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
