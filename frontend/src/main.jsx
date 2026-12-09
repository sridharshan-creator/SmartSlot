import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import "@fontsource-variable/dm-sans";
import "./index.css";
import { motion, AnimatePresence, MotionConfig, useReducedMotion } from "framer-motion";
import { AuthProvider, useAuth } from "./AuthContext";
import Navbar from "./components/Navbar";
import Home from "./pages/Home";
import BusinessPage from "./pages/BusinessPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
import MyBookings from "./pages/MyBookings";
import MyProfile from "./pages/MyProfile";
import ProviderDashboard from "./pages/ProviderDashboard";
import AdminDashboard from "./pages/AdminDashboard";

function Protected({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="p-8">Loading…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}

function PageLayout(){
 const location=useLocation(),reduce=useReducedMotion();
 return <><Navbar/><main className="app-shell"><AnimatePresence mode="wait" initial={false}><motion.div key={location.pathname} initial={reduce?false:{opacity:0,y:12,scale:.992}} animate={{opacity:1,y:0,scale:1}} exit={reduce?{opacity:1}:{opacity:0,y:-5,scale:.998,transition:{duration:.13,ease:[.4,0,1,1]}}} transition={reduce?{duration:0}:{opacity:{duration:.24,ease:[.2,.75,.2,1]},y:{type:"spring",stiffness:280,damping:30,mass:.9},scale:{type:"spring",stiffness:300,damping:32}}}>
 <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/business/:id" element={<BusinessPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/profile" element={<Protected><MyProfile /></Protected>} />
            <Route path="/my-bookings" element={<Protected role="customer"><MyBookings /></Protected>} />
            <Route path="/provider" element={<Protected role="provider"><ProviderDashboard /></Protected>} />
            <Route path="/admin" element={<Protected role="admin"><AdminDashboard /></Protected>} />
            <Route path="*" element={<p className="p-8">Page not found.</p>} />
          </Routes>
 </motion.div></AnimatePresence></main></>;
}
function App(){
 return <AuthProvider><BrowserRouter><MotionConfig reducedMotion="user"><PageLayout/></MotionConfig></BrowserRouter></AuthProvider>;
}

createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
