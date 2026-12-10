import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Search, MapPin, ChevronRight, CalendarDays, HeartPulse, Scissors, Dumbbell, Camera, Wrench, GraduationCap, Car, Store } from "lucide-react";
import api, { errMsg } from "../api";
import { useAuth } from "../AuthContext";
import { RatingSummary } from "../components/Reviews";
import {useFavourites,FavouriteButton,SavedBusinesses} from "../components/Enhancements";

const categoryIcons={Clinic:HeartPulse,Salon:Scissors,Fitness:Dumbbell,Photography:Camera,Repair:Wrench,Tutor:GraduationCap,Automobile:Car};
export default function Home() {
  const {user}=useAuth();
  const favourites=useFavourites(user);
  const [showSaved,setShowSaved]=useState(false);
  const reduce=useReducedMotion();
  const [list, setList] = useState([]);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [sort, setSort] = useState("default");
  const [location, setLocation] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  // Load categories
  useEffect(() => {
    api.get("/categories")
      .then((r) => setCats(r.data))
      .catch(() => {});
  }, []);

  // Load businesses
  useEffect(() => {
    let active=true;
    const timer = setTimeout(() => {
      setLoading(true);

      const params = {
        q: q || undefined,
        category: cat || undefined,
        sort,
        lat: location?.latitude,
        lon: location?.longitude,
        radius: location ? 25 : undefined
      };

      api.get("/businesses", { params })
        .then((r) => {
          if(!active)return;
          setList(r.data);
          setError("");
          setMessage(
            location
              ? `${r.data.length} service(s) found within 25 km.`
              : ""
          );
        })
        .catch((e) => {
          if(!active)return;
          setError(errMsg(e));
          setList([]);
        })
        .finally(() => {if(active)setLoading(false)});

    }, 300);

    return () => {active=false;clearTimeout(timer)};
  }, [q, cat, location, sort]);

  // Detect customer location
  const findNearby = () => {
    if (!navigator.geolocation) {
      setError("Your browser does not support location detection.");
      return;
    }

    setError("");
    setMessage("Detecting your current location...");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        });

        setMessage("Location detected. Finding nearby services...");
      },
      (err) => {
        const messages = {
          1: "Location permission denied. Please allow location access.",
          2: "Unable to determine your location.",
          3: "Location request timed out. Please try again."
        };

        setMessage("");
        setError(messages[err.code] || "Location detection failed.");
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    );
  };

  const clearLocation = () => {
    setLocation(null);
    setMessage("Showing all available businesses.");
    setError("");
  };

  return (
    <div className="customer-page discovery-workspace">
      <section className="discovery-bento">
        <div className="editorial-hero"><div className="editorial-copy"><span className="eyebrow">Discover · Book · Experience</span><h1>Your day,<br/><span>beautifully planned.</span></h1><p>Local services. Effortless appointments.</p><div className="hero-search search-field"><Search size={19}/><input aria-label="Search businesses" className="input" placeholder="Find a service or business" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")document.getElementById("discover-services")?.scrollIntoView({behavior:reduce?"auto":"smooth"})}}/></div><button className="btn" type="button" onClick={()=>document.getElementById("discover-services")?.scrollIntoView({behavior:reduce?"auto":"smooth"})}>Explore services <ChevronRight size={17}/></button></div></div>
        <div className="discovery-side"><div className="card discovery-side-card"><MapPin size={26}/><span className="eyebrow">Local discovery</span><strong>Within 25 km</strong><button className="btn-ghost" type="button" onClick={findNearby}>Find nearby <ChevronRight size={16}/></button></div><div className="card discovery-side-card discovery-accent"><CalendarDays size={26}/><span className="eyebrow">Your schedule</span><strong>Make time.</strong>{user?.role==="customer"?<Link className="btn-ghost" to="/my-bookings">My appointments <ChevronRight size={16}/></Link>:<Link className="btn-ghost" to={user?"/profile":"/register"}>{user?"My account":"Get started"} <ChevronRight size={16}/></Link>}</div></div>
      </section>

      {/* Location search */}
      <div id="discover-services" className="discovery-panel discovery-search mb-5 space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold">
              Discover services near you
            </h2>
            <p className="text-sm text-slate-500">
              Find providers within a 25 km radius.
            </p>
          </div>

          <button
            className="btn"
            onClick={findNearby}
            type="button"
          >
            <MapPin size={16} />
            Find Nearby Services
          </button>
        </div>

        {user?.role==="customer" && user.preferred_latitude!=null && user.preferred_longitude!=null && <button className="btn-ghost" onClick={()=>setLocation({latitude:user.preferred_latitude,longitude:user.preferred_longitude})}>Use saved location</button>}
        {location && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-800">
            <span>
              <MapPin size={14} className="mr-1 inline" />
              Your location is active
            </span>

            <button
              className="underline"
              onClick={clearLocation}
              type="button"
            >
              Show all businesses
            </button>
          </div>
        )}

        {message && (
          <p className="text-sm text-indigo-700">
            {message}
          </p>
        )}

        {error && (
          <p className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>

      {user?.role==="customer"&&<div className="mb-4 space-y-2"><button type="button" className="btn-ghost" aria-expanded={showSaved} onClick={()=>setShowSaved(v=>!v)}>Saved businesses ({favourites.rows.length})</button>{showSaved&&<SavedBusinesses favourites={favourites}/>}</div>}
      {/* Search and category filters */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <h2 className="section-title flex-1">Explore categories</h2>
        <select
          className="input sm:w-48" aria-label="Category"
          value={cat}
          onChange={(e) => setCat(e.target.value)}
        >
          <option value="">All categories</option>

          {cats.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="category-gallery" aria-label="Browse categories">{["",...cats].map(c=>{const Icon=categoryIcons[c]||Store;return <button key={c||"all"} type="button" className="category-chip" aria-pressed={cat===c} onClick={()=>setCat(c)}><Icon size={21}/><span>{c||"All services"}</span></button>})}</div>
      <label className="mb-3 flex items-center gap-2 text-sm">Sort by
        <select className="input max-w-xs" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="default">{location ? "Nearest first" : "Name"}</option>
          <option value="recommended">Recommended</option>
          <option value="rating">Highest rating</option>
          <option value="positive">Positive reviews</option>
        </select>
      </label>
      {sort === "recommended" && <p className="mb-3 text-xs text-slate-500">Ranked by positive feedback with review-count adjustment. Unrated providers appear last.</p>}
      {favourites.error&&<p role="alert" className="text-sm">{favourites.error}</p>}
      {/* Results */}
      <div className="results-heading mb-3 flex items-center justify-between">
        <h2 className="font-semibold">
          {location ? "Nearby Services" : "Available Businesses"}
        </h2>

        <span className="text-sm text-slate-500">
          {list.length} result(s)
        </span>
      </div>

      {loading && !list.length && <div className="grid gap-3 sm:grid-cols-2" role="status" aria-label="Finding services">{[0,1,2,3].map(i=><div key={i} className="card space-y-3"><div className="skeleton h-5 w-2/3"/><div className="skeleton h-4 w-1/3"/><div className="skeleton h-12 w-full"/></div>)}</div>}

      <motion.div className="business-grid directory-grid" aria-busy={loading}>
        <AnimatePresence initial={false}>{list.map((b) => (
          <motion.div className="flex-col gap-2 business-grid-item" key={b.id} initial={reduce?false:{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0,transition:{duration:reduce?0:.14}}} transition={{duration:reduce?0:.28,ease:[.22,.8,.24,1]}}><Link
            key={b.id}
            to={`/business/${b.id}`}
            className="card business-tile"
          >
            <div className="business-symbol" aria-hidden="true">{(()=>{const Icon=categoryIcons[b.category]||Store;return <Icon size={24}/>})()}</div>
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-semibold">
                {b.name}
              </h2>

              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">
                {b.category}
              </span>
            </div>

            <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
              <MapPin size={14} />
              {b.city || "—"}
            </p>

            {location && b.distance_km !== undefined && (
              <p className="mt-2 text-sm font-semibold text-green-700">
                {b.distance_km} km away
              </p>
            )}

            <RatingSummary data={b} />
            <p className="mt-2 line-clamp-2 text-sm">
              {b.description}
            </p>

            <p className="mt-2 text-xs text-slate-400">
              {b.services?.length || 0} service(s)
            </p>

            <p className="mt-auto flex items-center justify-between text-sm font-semibold text-indigo-600">
              View services <ChevronRight size={17}/>
            </p>
          </Link>{user?.role==="customer"&&<FavouriteButton business={b} favourites={favourites}/>}</motion.div>
        ))}</AnimatePresence>
      </motion.div>

      {!loading && !list.length && !error && (
        <div className="card py-8 text-center">
          <MapPin
            size={30}
            className="mx-auto mb-2 text-slate-400"
          />

          <p className="font-medium">
            No businesses found.
          </p>

          <p className="mt-1 text-sm text-slate-500">
            Try changing your search or category.
          </p>
        </div>
      )}
    </div>
  );
}