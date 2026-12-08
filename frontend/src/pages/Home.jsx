import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, MapPin } from "lucide-react";
import api, { errMsg } from "../api";
import { useAuth } from "../AuthContext";
import { RatingSummary } from "../components/Reviews";

export default function Home() {
  const {user}=useAuth();
  const [list, setList] = useState([]);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [sort, setSort] = useState("default");
  const [location, setLocation] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Load categories
  useEffect(() => {
    api.get("/categories")
      .then((r) => setCats(r.data))
      .catch(() => {});
  }, []);

  // Load businesses
  useEffect(() => {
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
          setList(r.data);
          setError("");
          setMessage(
            location
              ? `${r.data.length} service(s) found within 25 km.`
              : ""
          );
        })
        .catch((e) => {
          setError(errMsg(e));
          setList([]);
        })
        .finally(() => setLoading(false));

    }, 300);

    return () => clearTimeout(timer);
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
    <div>
      <h1 className="mb-1 text-2xl font-bold">
        Book any service, in one place
      </h1>

      <p className="mb-4 text-slate-500">
        Clinics, salons, repair centers, tutors and more.
      </p>

      {/* Location search */}
      <div className="card mb-4 space-y-3">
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

      {/* Search and category filters */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-3 top-3 text-slate-400"
          />

          <input
            className="input pl-9"
            placeholder="Search businesses..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <select
          className="input sm:w-48"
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

      <label className="mb-3 flex items-center gap-2 text-sm">Sort by
        <select className="input max-w-xs" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="default">{location ? "Nearest first" : "Name"}</option>
          <option value="recommended">Recommended</option>
          <option value="rating">Highest rating</option>
          <option value="positive">Positive reviews</option>
        </select>
      </label>
      {sort === "recommended" && <p className="mb-3 text-xs text-slate-500">Ranked by positive feedback with review-count adjustment. Unrated providers appear last.</p>}
      {/* Results */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">
          {location ? "Nearby Services" : "Available Businesses"}
        </h2>

        <span className="text-sm text-slate-500">
          {list.length} result(s)
        </span>
      </div>

      {loading && (
        <p className="py-4 text-slate-500">
          Finding services...
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {list.map((b) => (
          <Link
            key={b.id}
            to={`/business/${b.id}`}
            className="card hover:border-indigo-400"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-semibold">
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
                📍 {b.distance_km} km away
              </p>
            )}

            <RatingSummary data={b} />
            <p className="mt-2 line-clamp-2 text-sm">
              {b.description}
            </p>

            <p className="mt-2 text-xs text-slate-400">
              {b.services?.length || 0} service(s)
            </p>

            <p className="mt-3 text-sm font-medium text-indigo-600">
              View services →
            </p>
          </Link>
        ))}
      </div>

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