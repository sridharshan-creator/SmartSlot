import React, {useLayoutEffect,useRef,lazy,Suspense} from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import "@fontsource-variable/dm-sans";
import "./index.css";
import "./native.css";
import "./dualtone.css";
import "./liquid.css";
import {LiveEffectsProvider,LiveBackdrop} from "./components/LiveEffects";
import LoadingScreen from "./components/LoadingScreen";
import {ErrorPage,ServiceAvailability,PageErrorBoundary} from "./components/ErrorPage";
import "./status.css";
import {useScrollReveal} from "./components/ScrollReveal";
import "./motion.css";
import { MotionConfig } from "framer-motion";
import { AuthProvider, useAuth } from "./AuthContext";
import Navbar from "./components/Navbar";
import {ThemeProvider,FeedbackHost} from "./components/UIFeedback";
import Home from "./pages/Home";
import BusinessPage from "./pages/BusinessPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
const MyBookings=lazy(()=>import("./pages/MyBookings"));
import MyProfile from "./pages/MyProfile";
const ProviderDashboard=lazy(()=>import("./pages/ProviderDashboard"));
const AdminDashboard=lazy(()=>import("./pages/AdminDashboard"));

function Protected({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen message="Restoring your session"/>;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to="/" replace />;
  return children;
}

function PageLayout(){
 const location=useLocation();
 const {loading}=useAuth();
 const routeRef=useRef(null);
 useScrollReveal(routeRef,location.pathname,loading);
 useLayoutEffect(()=>{window.scrollTo({top:0,left:0,behavior:"instant"})},[location.pathname]);
 if(loading)return <LoadingScreen full message="Restoring your session"/>;
 return <><Navbar/><main className="app-shell"><div ref={routeRef} className="route-enter" data-page={location.pathname.startsWith("/business/")?"business":location.pathname.slice(1)||"home"} key={location.pathname}>
 <PageErrorBoundary key={location.pathname}><Suspense fallback={<LoadingScreen message={location.pathname==="/"? "Preparing your slots":"Preparing your appointments"}/>}><Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/business/:id" element={<BusinessPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/profile" element={<Protected><MyProfile /></Protected>} />
            <Route path="/my-bookings" element={<Protected role="customer"><MyBookings /></Protected>} />
            <Route path="/provider" element={<Protected role="provider"><ProviderDashboard /></Protected>} />
            <Route path="/admin" element={<Protected role="admin"><AdminDashboard /></Protected>} />
            <Route path="*" element={<ErrorPage code={404}/>}/>
          </Routes></Suspense></PageErrorBoundary>
 </div></main></>;
}
function App(){
 return <AuthProvider><BrowserRouter><MotionConfig reducedMotion="user" transition={{duration:.8,ease:[.22,.75,.18,1]}}><ThemeProvider><LiveEffectsProvider><LiveBackdrop/><PageLayout/><FeedbackHost/><ServiceAvailability/></LiveEffectsProvider></ThemeProvider></MotionConfig></BrowserRouter></AuthProvider>;
}

createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
