"use client";
import { useEffect, useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueries } from "@tanstack/react-query";
import {
  ArrowUp,
  ArrowDown,
  MapPin,
  LocateFixed,
  Maximize2,
  Minimize2,
  Sparkles,
  Heart,
  Route,
  Search,
  ShieldPlus,
  X,
  GripVertical,
  Compass,
} from "lucide-react";
import {
  api,
  defaults,
  atlasPlaces,
  get,
  photos,
  nearest,
  money,
  useText,
  useUI,
  today,
  type Trip,
  type Road,
  type Plan,
} from "./core";
import Canvas, { satellite, decode, palette, type Point } from "./AtlasCanvas";
import MapWeather from "./MapWeather";
import Notices from "./Notices";

const categories: Record<string, [string, string]> = {
  attraction: ["Attractions", "দর্শনীয় স্থান"],
  hotel: ["Hotels & stays", "হোটেল ও আবাসন"],
  restaurant: ["Restaurants", "রেস্তোরাঁ"],
  cafe: ["Cafés", "ক্যাফে"],
  hospital: ["Hospitals", "হাসপাতাল"],
  pharmacy: ["Pharmacies", "ফার্মেসি"],
  police: ["Police stations", "পুলিশ স্টেশন"],
  fire_station: ["Fire stations", "ফায়ার সার্ভিস"],
  atm: ["ATMs", "এটিএম"],
  bus_station: ["Bus terminals", "বাস টার্মিনাল"],
  railway_station: ["Railway stations", "রেলস্টেশন"],
  fuel: ["Petrol stations", "পেট্রোল পাম্প"],
  emergency: ["All emergency services", "সব জরুরি সেবা"],
};
const safety = ["emergency", "hospital", "pharmacy", "police", "fire_station"];
const modes: Record<string, [string, string]> = {
  car: ["Car", "গাড়ি"],
  walk: ["Walking", "হাঁটা"],
  motorcycle: ["Motorcycle", "মোটরসাইকেল"],
  bus: ["Bus", "বাস"],
  train: ["Train", "ট্রেন"],
  ferry: ["Ferry", "ফেরি"],
};
const ids = new Set(atlasPlaces.map((x) => x.id));
type Tab = "discover" | "near" | "route" | "safety" | "ai" | "saved";
type Advice = {
  action: string;
  origin?: string;
  destinations: string[];
  days?: number;
  category: string;
  radius: number;
};
function useDelay<T>(value: T, delay: number) {
  const [v, set] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => set(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}
export default function Atlas({
  trip,
  save,
}: {
  trip?: Trip;
  save?: (v: Trip) => Promise<boolean>;
}) {
  const router = useRouter(),
    t = useText(),
    { dark, favorites, ai } = useUI();
  const [plan, setPlan] = useState<Plan>(trip?.request || defaults),
    [mode, setMode] = useState(
      trip?.atlas?.roads[0]?.mode ||
        (
          {
            Motorcycle: "motorcycle",
            Bus: "bus",
            Train: "train",
            Ferry: "ferry",
          } as Record<string, string>
        )[trip?.request.transport || ""] ||
        "car",
    );
  const [tab, show] = useState<Tab>(trip ? "route" : "discover"),
    [search, query] = useState(""),
    [kind, filter] = useState(""),
    [focus, pick] = useState<Point>(),
    [center, locate] = useState<Point>(
      get(plan.destinations[0] || plan.origin),
    ),
    [category, choose] = useState("attraction"),
    [radius, range] = useState(10);
  const [gps, position] = useState<GeolocationCoordinates>(),
    [following, track] = useState(false),
    [error, msg] = useState(""),
    [offline, disconnect] = useState(!navigator.onLine),
    [failed, fail] = useState(false);
  const [layer, style] = useState(dark ? "dark" : "street"),
    [full, expand] = useState(false),
    [raised, lift] = useState(false),
    [fit, frame] = useState(0),
    [day, highlight] = useState(0),
    [choices, selectRoad] = useState<Record<string, number>>({});
  const [pins, mark] = useState(trip?.atlas?.pins || []),
    [notes, write] = useState(trip?.atlas?.notes || ""),
    [busy, wait] = useState(false),
    [question, ask] = useState(""),
    [along, corridor] = useState<Point[]>(),
    [preview, review] = useState<Trip>();
  const drag = useRef(0),
    touch = useRef(0),
    scroll = useRef<HTMLDivElement>(null);
  const editable = trip?.role !== "viewer",
    dest = plan.destinations,
    stops = [plan.origin, ...dest],
    days = 1 + (Date.parse(plan.end) - Date.parse(plan.start)) / 86400000;
  const visit = dest
    .map((_, i) => 1 + Math.ceil((i * days) / dest.length))
    .concat(days);
  const near = tab === "near" || tab === "safety";
  const name = (p: Point) => t(p.name, p.bn || p.name);
  const label = (id: string) => name(get(id));
  const key = useDelay(search.trim().toLowerCase(), 210);
  const results = useMemo(
    () =>
      atlasPlaces.filter(
        (p) =>
          (key || p.type !== "upazila") &&
          (!kind || kind === p.type || p.kind === kind) &&
          (!key ||
            [p.name, p.bn, get(p.parent!).name, get(p.parent!).bn]
              .join(" ")
              .toLowerCase()
              .includes(key)),
      ),
    [key, kind],
  );
  const profiles = useQuery({
    queryKey: ["profiles"],
    queryFn: () => api<string[]>("/maps/profiles"),
  });
  const supported = !!profiles.data?.includes(mode);
  const email=useUI(s=>s.email)
  const personal=useQuery({queryKey:["map-favorites",email],queryFn:()=>api<Point[]>("/maps/favorites"),gcTime:0})
  const bookmarked=personal.data?.some(p=>p.id===focus?.id)
  const routeKey = stops.join(",") + mode,
    stable = useDelay(routeKey, 450);
  const legs = useQueries({
    queries: (dest.length ? stops : []).map((origin, i) => {
      const destination = stops[i + 1] || plan.origin;
      return {
        queryKey: ["atlas-road", mode, origin, destination],
        enabled: supported && stable === routeKey,
        staleTime: 3600000,
        queryFn: () => api<Road[]>("/maps/road", { origin, destination, mode }),
      };
    }),
  });
  const roads = legs.map(
    (leg, i) =>
      leg.data?.[choices[routeKey + i] || 0] ||
      leg.data?.[0] ||
      trip?.atlas?.roads.find(
        (r) =>
          r.mode === mode &&
          r.origin === stops[i] &&
          r.destination === (stops[i + 1] || plan.origin),
      ),
  );
  const complete = roads.length > 0 && roads.every(Boolean);
  const km = roads.reduce((n, r) => n + (r?.km || 0), 0),
    min = roads.reduce((n, r) => n + (r?.minutes || 0), 0);
  const rate = mode === "walk" ? 0 : mode === "car" ? 20 : 6,
    seats = mode === "car" ? 4 : 2;
  const lat = +center.lat.toFixed(3),
    lon = +center.lon.toFixed(3);
  const positionKey = lat + "," + lon,
    settled = useDelay(positionKey, 600);
  const nearby = useQuery({
    queryKey: ["atlas-near", lat, lon, radius, category],
    enabled: near && !along && positionKey === settled,
    queryFn: () => api<Point[]>("/maps/nearby", { lat, lon, radius, category }),
    gcTime: 0,
  });
  const saved = useQuery({
    queryKey: ["map-pins", pins],
    enabled: pins.length > 0,
    queryFn: () => api<Point[]>("/maps/pins", pins),
    placeholderData:trip?.pins?.filter(p=>pins.includes(p.id)),
  });
  const list = near
    ? along || nearby.data || []
    : tab === "saved"
      ? Array.from(new Map([...favorites.map(get), ...(personal.data||[]), ...(saved.data || [])].map(p=>[p.id,p])).values())
      : results;
  const points = tab === "discover" || tab === "saved" || near ? list : [];
  const changed =
    !!trip && JSON.stringify(plan) !== JSON.stringify(trip.request);
  const active = focus && ids.has(focus.id) ? get(focus.id) : null;
  useEffect(() => {
    style(dark ? "dark" : "street");
  }, [dark]);
  useEffect(() => {
    const status = () => disconnect(!navigator.onLine),
      exit = (e: KeyboardEvent) => {
        if (e.key === "Escape") expand(false);
      };
    window.addEventListener("offline", status);
    window.addEventListener("online", status);
    window.addEventListener("keydown", exit);
    return () => {
      window.removeEventListener("offline", status);
      window.removeEventListener("online", status);
      window.removeEventListener("keydown", exit);
    };
  }, []);
  useEffect(() => {
    if (!following) return;
    const denied = () => {
      track(false);
      position(undefined);
      locate(get(plan.origin))
      msg(
        t(
          "Location unavailable. Tap the map or search manually.",
          "অবস্থান পাওয়া যায়নি। মানচিত্রে চাপুন বা খুঁজুন।",
        ),
      );
    };
    if (!navigator.geolocation) {
      denied();
      return;
    }
    let live = true;
    const id = navigator.geolocation.watchPosition(
      ({ coords: c }) => {
        if (!live) return;
        position(c);
        locate({
          id: "gps",
          name: "My location",
          bn: "আমার অবস্থান",
          lat: c.latitude,
          lon: c.longitude,
        });
      },
      () => {
        if (live) denied();
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
    );
    return () => {
      live = false;
      navigator.geolocation.clearWatch(id);
    };
  }, [following]);
  function stop() {
    track(false);
    position(undefined);
    if (center.id === "gps") locate(get(plan.origin));
  }
  function open(next: Tab) {
    show(next);
    lift(true);
    msg("");
    corridor(undefined);
    scroll.current?.scrollTo(0, 0);
    if (next === "safety") choose("emergency");
    if (next === "near" && category === "emergency") choose("attraction");
    if (next === "route") {
      pick(undefined);
      frame((n) => n + 1);
    }
  }
  function select(p: Point) {
    pick({ ...p });
    lift(true);
    scroll.current?.scrollTo(0, 0);
    if (ids.has(p.id) && !near) {
      stop();
      locate(p);
    }
  }
  function manual(y: number, x: number) {
    if (y < 20 || y > 27 || x < 88 || x > 93)
      return msg(t("Select an area in Bangladesh", "বাংলাদেশের এলাকা বাছুন"));
    stop();
    const p = nearest(y, x);
    locate(p);
    select(p);
    msg(t("Nearest catalog area", "কাছের এলাকা") + " · " + name(p));
  }
  function change(patch: Partial<Plan>) {
    const next = { ...plan, ...patch };
    if (
      next.destinations.length > 5 ||
      (trip && (!next.destinations.length || next.destinations.length > days))
    )
      return msg(
        t(
          "Allow 1–5 stops, one day per stop.",
          "১–৫টি গন্তব্য, প্রতিটির জন্য এক দিন রাখুন।",
        ),
      );
    if (!trip && next.destinations.length > days)
      next.end = today(next.destinations.length);
    setPlan(next);
    review(undefined);
    highlight(0);
    open("route");
  }
  function move(i: number, j: number) {
    const order = [...dest];
    order.splice(j, 0, ...order.splice(i, 1));
    change({ destinations: order });
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    wait(true);
    msg("");
    try {
      await action();
    } catch (e) {
      msg((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function optimize() {
    const v = await api<{ destinations: string[]; saved: number }>(
      "/maps/optimize",
      { plan, mode },
    );
    change({ destinations: v.destinations });
    msg(
      t("Estimated minutes saved", "সম্ভাব্য সময় সাশ্রয় (মিনিট)") +
        " · " +
        v.saved,
    );
  }
  async function restaurants() {
    const coords = roads.flatMap((r) => (r ? decode(r.line) : []));
    if (!complete || !coords.length)
      throw Error(
        t("Calculate a complete route first", "আগে সম্পূর্ণ রুট তৈরি করুন"),
      );
    const samples = coords.filter(
      (_, i) => i % Math.ceil(coords.length / 150) === 0,
    );
    const places = await api<Point[]>("/maps/along", { samples });
    open("near");
    pick(undefined);
    choose("restaurant");
    corridor(places);
    frame((n) => n + 1);
  }
  async function advise() {
    const v = await api<Advice>("/maps/advice", {
      plan,
      mode,
      question,
      focus: active?.id || dest[0] || plan.origin,
    });
    if (v.action === "optimize") return optimize();
    if (v.action === "along") return restaurants();
    if (v.action === "nearby") {
      open("near");
      choose(v.category);
      range(v.radius);
      pick(undefined);
      return;
    }
    if (!trip && v.days && v.days < v.destinations.length)
      throw Error("Allow one day per destination");
    change({
      origin: v.origin || plan.origin,
      destinations: v.destinations,
      ...(!trip && v.days
        ? { end: today(Math.max(v.days, v.destinations.length)) }
        : {}),
    });
    msg(
      t(
        "AI draft · Check the measured route and forecast before saving.",
        "এআই খসড়া · সেভ করার আগে রুট ও আবহাওয়া দেখুন।",
      ),
    );
  }
  async function persist() {
    if (!trip || !save) return;
    if (changed && !preview) {
      const v = await api<Trip>("/maps/preview/" + trip.id, {
        revision: trip.revision,
        plan,
      });
      review(v);
      open("route");
      return;
    }
    const atlas = { pins, notes, roads: complete ? (roads as Road[]) : [] };
    if (!(await save({ ...trip, ...preview, atlas })))
      throw Error(
        t(
          "Save failed. Check the trip notice.",
          "সেভ হয়নি। ট্রিপের বার্তা দেখুন।",
        ),
      );
  }
  function favorite(p: Point) {
    const values = favorites.includes(p.id)
      ? favorites.filter((k) => k !== p.id)
      : [...favorites, p.id];
    localStorage.likes = JSON.stringify(values);
    useUI.setState({ favorites: values });
  }
  function cards(data: Point[]) {
    return data.map((p) => (
      <button className="atlas-card" key={p.id} onClick={() => select(p)}>
        {photos[p.id] ? (
          <img src={photos[p.id]} alt="" loading="lazy" />
        ) : (
          <MapPin size={19} />
        )}
        <span>
          <strong>{name(p)}</strong>
          <small>
            {p.parent ? label(p.parent) + " · " : ""}
            {p.detail || p.kind || t("Area", "এলাকা")}
          </small>
        </span>
        {p.km != null && <b>{p.km.toFixed(2)} km</b>}
      </button>
    ));
  }

  return (
    <section className={"atlas-app" + (full ? " expanded" : "")}>
      <div className="atlas-stage">
        <Canvas
          {...{
            points,
            stops,
            roads,
            focus,
            select,
            manual,
            gps,
            layer,
            fit,
            day,
          }}
          days={visit}
          nearby={near&&!along&&!gps?center:undefined}
          radius={radius}
          failed={fail}
        />
        <div className="atlas-tools">
          <button
            title={t("Fullscreen", "পূর্ণপর্দা")}
            aria-label="Fullscreen"
            onClick={() => expand(!full)}
          >
            {full ? <Minimize2 /> : <Maximize2 />}
          </button>
          <button
            aria-pressed={following}
            onClick={() => {
              msg("");
              pick(undefined);
              if (following) stop();
              else track(true);
            }}
          >
            <LocateFixed />{" "}
            {following
              ? t("Stop tracking", "বন্ধ করুন")
              : t("My Location", "আমার অবস্থান")}
          </button>
          <select
            aria-label="Map layer"
            value={layer}
            onChange={(e) => style(e.target.value)}
          >
            <option value="street">{t("Street", "রাস্তা")}</option>
            <option value="dark">{t("Dark", "ডার্ক")}</option>
            {satellite && (
              <option value="satellite">{t("Satellite", "স্যাটেলাইট")}</option>
            )}
          </select>
        </div>
        <div className="atlas-feedback" role="status">
          {gps && <span>GPS ±{Math.round(gps.accuracy)} m</span>}
          {offline ? (
            <span>
              {t(
                "Offline · No live routes, search or weather",
                "অফলাইন · লাইভ রুট, অনুসন্ধান ও আবহাওয়া বন্ধ",
              )}{" "}
              <a href="/offline.html">{t("Copies", "কপি")}</a>
            </span>
          ) : (
            failed && (
              <span>{t("Some tiles unavailable", "কিছু মানচিত্র লোড হয়নি")}</span>
            )
          )}
          {error && <button onClick={() => msg("")}>{error} ×</button>}
        </div>
        <button
          className="atlas-assist"
          onClick={() => {
            open("ai");
            pick(undefined);
          }}
        >
          <Sparkles size={18} />
          {t("Ask AI", "এআই সহায়তা")}
        </button>
      </div>
      <div className={"atlas-sheet" + (raised ? " raised" : "")}>
        <button
          className="atlas-handle"
          aria-label="Toggle panel"
          onPointerDown={(e) => (touch.current = e.clientY)}
          onPointerUp={(e) => {
            if (Math.abs(e.clientY - touch.current) > 12)
              lift(e.clientY < touch.current);
            else lift(!raised);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") lift(!raised);
          }}
        >
          <span />
        </button>
        <div className="atlas-tabs">
          {(
            [
              ["discover", Compass, t("Explore", "ঘুরুন")],
              ["near", Search, t("Nearby", "কাছে")],
              ["route", Route, t("Route", "রুট")],
              ["safety", ShieldPlus, t("Safety", "জরুরি")],
              ["saved", Heart, t("Saved", "সেভ")],
            ] as const
          ).map(([k, Icon, title]) => (
            <button
              key={k}
              aria-pressed={tab === k}
              onClick={() => {
                open(k);
                pick(undefined);
              }}
            >
              <Icon size={18} />
              {title}
            </button>
          ))}
        </div>
        <div className="atlas-scroll" ref={scroll}>
          {focus && (
            <article className="atlas-detail-card">
              {photos[focus.id] && (
                <img src={photos[focus.id]} alt={name(focus)} />
              )}
              <div className="atlas-row">
                <h3>{name(focus)}</h3>
                <button
                  aria-label="Close details"
                  onClick={() => pick(undefined)}
                >
                  <X size={17} />
                </button>
              </div>
              <p>
                {focus.parent && label(focus.parent)} ·{" "}
                {focus.detail || focus.kind || t("Area", "এলাকা")}{" "}
                {focus.km != null && " · " + focus.km.toFixed(2) + " km"}
              </p>
              {active?.spots?.length ? <p>{active.spots.join(" · ")}</p> : null}
              <div className="atlas-actions">
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    "https://www.google.com/maps/dir/?api=1&destination=" +
                    focus.lat +
                    "," +
                    focus.lon
                  }
                >
                  {t("Directions ↗", "দিকনির্দেশ ↗")}
                </a>
                <button disabled={busy} aria-pressed={!!bookmarked} onClick={()=>run(async()=>{
                  await api("/maps/favorites/"+focus.id,undefined,bookmarked?"DELETE":"POST")
                  await personal.refetch()
                })}>{bookmarked?t("Remove private bookmark","ব্যক্তিগত বুকমার্ক সরান"):t("Bookmark privately","ব্যক্তিগত বুকমার্ক")}</button>
                {active && (
                  <>
                    <button
                      aria-pressed={favorites.includes(active.id)}
                      onClick={() => favorite(active)}
                    >
                      <Heart size={15} />
                      {t("Favorite", "পছন্দ")}
                    </button>
                    <button onClick={() => change({ origin: active.id })}>
                      {t("Start here", "এখান থেকে")}
                    </button>
                    <button
                      disabled={
                        active.id === plan.origin && !dest.includes(active.id)
                      }
                      onClick={() =>
                        change({
                          destinations: dest.includes(active.id)
                            ? dest.filter((k) => k !== active.id)
                            : [...dest, active.id],
                        })
                      }
                    >
                      {dest.includes(active.id)
                        ? t("Remove stop", "বাদ দিন")
                        : t("Add stop", "যোগ করুন")}
                    </button>
                    <button
                      onClick={() => {
                        stop();
                        locate(active);
                        open("near");
                        pick(undefined);
                      }}
                    >
                      {t("Explore nearby", "আশেপাশে দেখুন")}
                    </button>
                  </>
                )}
                {focus.detail && trip && editable && (
                  <button
                    onClick={() => {
                      mark(
                        pins.includes(focus.id)
                          ? pins.filter((x) => x !== focus.id)
                          : [...pins, focus.id],
                      );
                      open("saved");
                      pick(undefined);
                    }}
                  >
                    {pins.includes(focus.id)
                      ? t("Remove pin", "পিন সরান")
                      : t("Save to trip", "ট্রিপে রাখুন")}
                  </button>
                )}
              </div>
              {focus.detail && !trip && <TripPin point={focus} />}
              {focus.detail && (
                <small>
                  {t(
                    "OSM snapshot · Phone, hours and ratings unavailable. Verify locally.",
                    "ওএসএম কপি · ফোন, সময় ও রেটিং নেই। স্থানীয়ভাবে যাচাই করুন।",
                  )}
                </small>
              )}
              {active && (
                <>
                  <MapWeather
                    id={active.id}
                    ask={() => {
                      ask(
                        "Suggest an alternative to " +
                          active.name +
                          " due to weather",
                      );
                      open("ai");
                      pick(undefined);
                    }}
                  />
                  <Notices id={active.id} />
                </>
              )}
            </article>
          )}
          {tab === "discover" && (
            <>
              <h3>{t("Explore Bangladesh", "বাংলাদেশ ঘুরুন")}</h3>
              <input
                type="search"
                placeholder={t(
                  "Search 64 districts & destinations",
                  "৬৪ জেলা ও গন্তব্য খুঁজুন",
                )}
                value={search}
                onFocus={() => lift(true)}
                onChange={(e) => {
                  query(e.target.value);
                  pick(undefined);
                }}
              />
              <select
                aria-label="Filter places"
                value={kind}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">{t("All places", "সব স্থান")}</option>
                {[
                  "destination",
                  "district",
                  "landmark",
                  "Beach",
                  "Nature",
                  "Heritage",
                  "Hills",
                ].map((x, i) => (
                  <option key={x} value={x}>
                    {t(
                      x,
                      [
                        "গন্তব্য",
                        "জেলা",
                        "দর্শনীয় স্থান",
                        "সৈকত",
                        "প্রকৃতি",
                        "ঐতিহ্য",
                        "পাহাড়",
                      ][i],
                    )}
                  </option>
                ))}
              </select>
              {!results.length && <p>{t("No matches", "কিছু পাওয়া যায়নি")}</p>}
              {cards(results.slice(0, 60))}
            </>
          )}
          {near && (
            <>
              <h3>
                {tab === "safety"
                  ? t("Emergency services", "জরুরি সেবা")
                  : t("Nearby", "কাছাকাছি")}
              </h3>
              {along ? (
                <button onClick={() => corridor(undefined)}>
                  {t(
                    "Within 1 km of sampled route points · Clear",
                    "রুটের নমুনা বিন্দুর ১ কিমির মধ্যে · মুছুন",
                  )}
                </button>
              ) : (
                <>
                  <p>
                    {name(center)} ·{" "}
                    {t(
                      "Approximate straight-line distance",
                      "আনুমানিক সরলরেখার দূরত্ব",
                    )}
                  </p>
                  <small>
                    {t(
                      "Nearby sends the center rounded to 0.001° to this server.",
                      "কাছাকাছি খুঁজতে ০.০০১° পর্যন্ত অবস্থান সার্ভারে পাঠানো হয়।",
                    )}
                  </small>
                  <div className="atlas-row">
                    <select
                      aria-label="Category"
                      value={category}
                      onChange={(e) => {
                        choose(e.target.value);
                        pick(undefined);
                      }}
                    >
                      {(tab === "safety"
                        ? safety
                        : Object.keys(categories)
                      ).map((k) => (
                        <option key={k} value={k}>
                          {t(...categories[k])}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Radius"
                      value={radius}
                      onChange={(e) => {
                        range(+e.target.value);
                        pick(undefined);
                      }}
                    >
                      {[1, 5, 10, 25, 50].map((r) => (
                        <option key={r} value={r}>
                          {r} km
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              {tab === "safety" && (
                <p>
                  {t(
                    "Map records may be outdated. No verified contacts available.",
                    "তথ্য পুরোনো হতে পারে। যাচাইকৃত ফোন নম্বর নেই।",
                  )}
                </p>
              )}
              {!along && nearby.isPending ? (
                <div className="skeleton" />
              ) : !along && nearby.isError ? (
                <button onClick={() => nearby.refetch()}>
                  {t("Search failed · Retry", "আবার চেষ্টা করুন")}
                </button>
              ) : !list.length ? (
                <p>{t("No mapped places found", "মানচিত্রে তথ্য নেই")}</p>
              ) : (
                cards(list)
              )}
            </>
          )}
          {tab === "route" && (
            <>
              <div className="atlas-row">
                <h3>{t("Your route", "আপনার রুট")}</h3>
                <button onClick={() => open("discover")}>
                  + {t("Stop", "গন্তব্য")}
                </button>
              </div>
              <button onClick={() => select(get(plan.origin))}>
                A · {label(plan.origin)}
              </button>
              {dest.map((k, i) => (
                <div
                  key={k}
                  className="atlas-stop"
                  draggable
                  onDragStart={() => (drag.current = i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => move(drag.current, i)}
                >
                  <GripVertical size={15} />
                  <button onClick={() => select(get(k))}>
                    {i + 1} · {label(k)}
                  </button>
                  <button
                    aria-label="Move up"
                    disabled={!i}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    aria-label="Move down"
                    disabled={i === dest.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    aria-label="Remove stop"
                    onClick={() =>
                      change({ destinations: dest.filter((x) => x !== k) })
                    }
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              <p>
                {t(
                  "Round trip · Select a marker to change the start or add stops.",
                  "যাওয়া-আসা · শুরু বা গন্তব্য বদলাতে মার্কার চাপুন।",
                )}
              </p>
              <select
                aria-label="Routing mode"
                value={mode}
                onChange={(e) => {
                  const mode=e.target.value
                  setMode(mode)
                  change({transport:mode==="car"?"Private car":modes[mode][0]})
                }}
              >
                {Object.keys(modes).map((k) => (
                  <option key={k} value={k}>
                    {t(...modes[k])}
                  </option>
                ))}
              </select>
              {!supported && !profiles.isPending && (
                <p>
                  {t(
                    "Verified routing unavailable for this mode.",
                    "এই বাহনের যাচাইকৃত রুট নেই।",
                  )}
                </p>
              )}
              {supported && dest.length > 1 && (
                <button disabled={busy} onClick={() => run(optimize)}>
                  {t("Optimize travel time", "সময় কমাতে সাজান")}
                </button>
              )}
              {supported &&
                legs.map((leg, i) => {
                  const r = roads[i];
                  return (
                    <div
                      key={i}
                      className="atlas-leg"
                      style={{ borderColor: palette[(visit[i] - 1) % 6] }}
                    >
                      <button
                        aria-pressed={day === visit[i]}
                        onClick={() => {
                          highlight(day === visit[i] ? 0 : visit[i]);
                          pick(undefined);
                        }}
                      >
                        {t("Day", "দিন")} {visit[i]} · {label(stops[i])} →{" "}
                        {label(stops[i + 1] || plan.origin)}
                      </button>
                      {r ? (
                        <p>
                          {r.km} km · {r.minutes} {t("min", "মিনিট")}{" "}
                          {leg.isError && t("Saved", "সেভ করা")}
                        </p>
                      ) : leg.isError ? (
                        <button onClick={() => leg.refetch()}>
                          {t("Unavailable · Retry", "পাওয়া যায়নি · আবার চেষ্টা")}
                        </button>
                      ) : (
                        <div className="skeleton" />
                      )}
                      {leg.data && leg.data.length > 1 && (
                        <select
                          aria-label="Alternative route"
                          value={choices[routeKey + i] || 0}
                          onChange={(e) =>
                            selectRoad({
                              ...choices,
                              [routeKey + i]: +e.target.value,
                            })
                          }
                        >
                          {leg.data.map((x, j) => (
                            <option key={j} value={j}>
                              {j + 1} · {x.km} km · {x.minutes} min
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              {complete && (
                <>
                  <b>
                    OSRM · {km.toFixed(1)} km · {min} min
                  </b>
                  <p>
                    {t("Illustrative only", "আনুমানিক")} ·{" "}
                    {money(
                      km *
                        rate *
                        Math.ceil((plan.adults + plan.children) / seats),
                    )}{" "}
                    · {money(rate)}/km{" "}
                    {rate > 0 && t("per vehicle, seats ", "প্রতি গাড়ি, আসন ")}
                    {rate > 0 && seats}.{" "}
                    {t(
                      "Excludes tolls. Separate from planner allowance.",
                      "টোল বাদে। প্ল্যানারের বরাদ্দ আলাদা।",
                    )}
                  </p>
                  <button disabled={busy} onClick={() => run(restaurants)}>
                    {t("Restaurants along route", "পথের রেস্তোরাঁ")}
                  </button>
                </>
              )}
              {!trip && (
                <>
                  <label>
                    {t("Budget (BDT)", "বাজেট (টাকা)")}
                    <input
                      type="number"
                      min={1}
                      value={plan.budget}
                      onChange={(e) =>
                        setPlan({ ...plan, budget: +e.target.value })
                      }
                    />
                  </label>
                  <label>
                    {t("Travelers", "যাত্রী")}
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={plan.adults}
                      onChange={(e) =>
                        setPlan({ ...plan, adults: +e.target.value })
                      }
                    />
                  </label>
                  <button
                    className="atlas-primary"
                    disabled={!dest.length}
                    onClick={() => {
                      sessionStorage.setItem(
                        "map-plan",
                        JSON.stringify({
                          ...plan,
                          transport:
                            mode === "car" ? "Private car" : modes[mode][0],
                        }),
                      );
                      router.push("/planner/map");
                    }}
                  >
                    {t("Review in planner", "প্ল্যানারে দেখুন")}
                  </button>
                </>
              )}
              {trip && (
                <details open={!!preview}>
                  <summary>{t("Itinerary", "দিনপঞ্জি")}</summary>
                  {(preview || trip).itinerary.map((d) => (
                    <p key={d.date}>
                      <strong>{d.date}</strong> ·{" "}
                      {d.activities.map((a) => a.title).join(" · ")}
                    </p>
                  ))}
                </details>
              )}
              {changed && (
                <button onClick={() => change(trip!.request)}>
                  {t("Reset draft", "আগের রুট")}
                </button>
              )}
            </>
          )}
          {tab === "saved" && (
            <>
              <h3>{t("Saved places", "সেভ করা স্থান")}</h3>
              {trip && (
                <label>
                  {t("Shared trip notes", "ট্রিপের নোট")}
                  <textarea
                    maxLength={3000}
                    readOnly={!editable}
                    value={notes}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
              )}
              {cards(list)}
              {!list.length && (
                <p>
                  {t(
                    "Favorite a destination or save nearby places to a trip.",
                    "গন্তব্য পছন্দ করুন বা ট্রিপে স্থান রাখুন।",
                  )}
                </p>
              )}
            </>
          )}
          {tab === "ai" && (
            <>
              <h3>{t("Ask Gemini", "জেমিনিকে জিজ্ঞাসা করুন")}</h3>
              <p>
                {t(
                  "Use your stops, budget, weather and available travel times to plan.",
                  "গন্তব্য, বাজেট, আবহাওয়া ও সময় দেখে পরিকল্পনা করুন।",
                )}
              </p>
              <textarea
                maxLength={500}
                value={question}
                placeholder={t(
                  "Plan 3 days from Dhaka to Sylhet",
                  "ঢাকা থেকে সিলেট ৩ দিনের ভ্রমণ",
                )}
                onChange={(e) => ask(e.target.value)}
              />
              <button
                className="atlas-primary"
                disabled={!ai || !question.trim() || busy}
                onClick={() => run(advise)}
              >
                {ai
                  ? t("Review suggestion", "পরামর্শ দেখুন")
                  : t("Gemini unavailable", "জেমিনি পাওয়া যাচ্ছে না")}
              </button>
            </>
          )}
          {busy && <div className="skeleton" />}
          <small>
            ©{" "}
            <a href="https://www.openstreetmap.org/copyright">
              OpenStreetMap contributors
            </a>{" "}
            · Geofabrik 2026-12-29 · ODbL ·{" "}
            <a href="https://www.geoboundaries.org/">geoBoundaries</a>
          </small>
        </div>
        {trip && editable && (
          <div className="atlas-save">
            {preview && (
              <p>
                {money(preview.budgets[trip.tier].total)} ·{" "}
                {t(
                  "Replace unlocked activities with the draft above?",
                  "খসড়া দিয়ে আনলক করা কাজ বদলাবেন?",
                )}
              </p>
            )}
            <button
              className="atlas-primary"
              disabled={busy}
              onClick={() => run(persist)}
            >
              {preview
                ? t("Confirm itinerary & budget", "ভ্রমণ ও বাজেট নিশ্চিত করুন")
                : changed
                  ? t("Preview changes", "পরিবর্তন দেখুন")
                  : t("Save map to trip", "ট্রিপে ম্যাপ সেভ করুন")}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
function TripPin({ point }: { point: Point }) {
  const t = useText(),
    [id, pick] = useState(""),
    [notice, msg] = useState("");
  const trips = useQuery({
    queryKey: ["map-trips"],
    queryFn: () => api<Trip[]>("/trips"),
    gcTime: 0,
  });
  const trip = trips.data?.find((x) => x.id === id);
  return (
    <>
      <select
        aria-label="Choose trip"
        value={id}
        onChange={(e) => {
          pick(e.target.value);
          msg("");
        }}
      >
        <option value="">{t("Choose a saved trip", "ট্রিপ বাছুন")}</option>
        {trips.data
          ?.filter((x) => x.role !== "viewer")
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.request.destinations.map((k) => get(k).name).join(" → ")} ·{" "}
              {x.request.start}
            </option>
          ))}
      </select>
      {trip && (
        <button
          disabled={trip.atlas?.pins.includes(point.id)}
          onClick={async () => {
            try {
              await api(
                "/trips/" + id + "?revision=" + trip.revision,
                {
                  ...trip,
                  atlas: {
                    ...trip.atlas,
                    pins: [...(trip.atlas?.pins || []), point.id],
                  },
                },
                "PATCH",
              );
              msg(t("Saved", "সেভ হয়েছে"));
              void trips.refetch();
            } catch (e) {
              msg((e as Error).message);
            }
          }}
        >
          {t("Save to trip", "ট্রিপে রাখুন")}
        </button>
      )}
      {notice}
    </>
  );
}
