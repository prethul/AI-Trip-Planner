"use client";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  MapPin,
  Users,
  CalendarDays,
  Sparkles,
  LocateFixed,
  Navigation,
  X,
  ArrowRight,

} from "lucide-react";
import {
  all,
  defaults,
  get,
  headers,
  nearest,
  Plan,
  Trip,
  url,
  useText,
  useUI,
  today,
  money,
} from "./core";
import { GeoMap } from "./Home";
import TripPrompt from "./TripPrompt";
import {WalletCards} from "lucide-react"
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useWallet, Wallet } from "./Coins";
export function Location({
  value,
  choose,
  origin = false,
}: {
  value: string;
  choose: (s: string) => void;
  origin?: boolean;
}) {
  const [q, set] = useState(""),
    [info, msg] = useState(""),
    [map, show] = useState(false),
    t = useText();
  const match = all.filter((d) =>
    [d.name, d.bn, get(d.parent!).name, get(d.parent!).bn]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  function gps() {
    msg("Locating…");
    if (!navigator.geolocation) return msg("GPS unavailable");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        const d = nearest(c.latitude, c.longitude);
        if (Math.hypot(d.lat - c.latitude, d.lon - c.longitude) > 0.7)
          return msg("Choose a location in Bangladesh");
        choose(d.id);
        msg("Nearest catalog area · " + d.name);
      },
      () =>
        msg(
          t(
            "Location unavailable. Search manually.",
            "অবস্থান পাওয়া যায়নি। লিখে খুঁজুন।",
          ),
        ),
      { timeout: 12000 },
    );
  }
  return (
    <div className="stack">
      <input
        aria-label="Search area"
        placeholder={t(
          "Search districts, cities or upazilas",
          "জেলা বা উপজেলা খুঁজুন",
        )}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <div className="flex flex-wrap gap-3">
        <button className="more" onClick={gps}>
          <LocateFixed size={18} />
          {t("Use my current location", "আমার অবস্থান")}
        </button>
        <button className="more" onClick={() => show(!map)}>
          {map ? "Close map" : "Pick nearest area on map"}
        </button>
      </div>
      {info && <p role="status">{info}</p>}
      {map && <GeoMap ids={[value || "sylhet"]} onPick={choose} />}
      <div className="locations">
        {!origin && !q && (
          <button onClick={() => choose("")}>
            <Sparkles size={17} />
            {t("Suggest a destination", "গন্তব্য প্রস্তাব করুন")}
          </button>
        )}
        {match.slice(0, 40).map((d) => (
          <button
            key={d.id}
            onClick={() => choose(d.id)}
            className={value === d.id ? "on" : ""}
          >
            <MapPin size={17} />
            {t(d.name, d.bn)}{" "}
            <span>
              {get(d.parent!).name} · {d.kind || d.type}
            </span>
          </button>
        ))}
        {!match.length && "No matches"}
      </div>
    </div>
  );
}
const preferences = {
  style:
    "Nature,Student,Adventure,Relaxation,Beach,Hills,Heritage,Family,Friends,Romantic,Backpacking,Luxury",
  hotel: "Standard,Budget,Premium,Resort,Homestay,Camping",
  transport: "Mixed,Bus,Train,Airplane,Launch,Ferry,Private car,Motorcycle",
  food: "Local,Budget,Family restaurant,Vegetarian,Halal",
};
export default function Planner({
  quick = false,
  destination = "",
}: {
  quick?: boolean;
  destination?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    router = useRouter(),
    t = useText(),
    { bn, ai, demo } = useUI();
  const wallet = useWallet(),
    client = useQueryClient();
  const pending = useRef<{ body: string; key: string } | null>(null);
  const insufficient = wallet.data && wallet.data.balance < wallet.data.price;
  const lowBalance = t(
    "Not enough coins for another plan.",
    "নতুন প্ল্যানের জন্য পর্যাপ্ত কয়েন নেই।",
  );
  const [p, set] = useState<Plan>(() => {
      const base = defaults();
      if (destination === "student-trip")
        return {
          ...base,
          adults: 4,
          budget: 8000,
          style: "Student",
          hotel: "Budget",
          food: "Budget",
          transport: "Bus",
          end: today(2),
        };
      if (destination === "weekend-trip") {
        const offset = (5 - new Date(today()).getUTCDay() + 7) % 7 || 7;
        return {
          ...base,
          destinations: ["coxs-bazar"],
          style: "Beach",
          start: today(offset),
          end: today(offset + 1),
        };
      }
      if (destination === "tea-trip")
        return { ...base, destinations: ["srimangal"] };
      return { ...base, destinations: destination ? [destination] : [] };
    }),
    [step, go] = useState(0),
    [error, msg] = useState(""),
    [stage, progress] = useState(""),
    [gpsNote,gpsMessage]=useState(""),[completed,mark]=useState<string[]>([]),
    abort = useRef<AbortController | null>(null);
  useEffect(() => {
    if (quick) set((v) => ({ ...v, start: today(1), end: today(3) }));
    return () => abort.current?.abort();
  }, [quick]);
  const change = (patch: Partial<Plan>) => {
    set({ ...p, ...patch });
    msg("");
  };
  const loc = (id: string) =>
    id ? t(get(id).name, get(id).bn) : t("Where to?", "কোথায় যাবেন?");
  const labels = [
    t("From", "যাত্রা শুরু"),
    t("To", "গন্তব্য"),
    t("Travel dates", "ভ্রমণের তারিখ"),
    t("Travelers", "ভ্রমণকারী"),
    t("Preferences", "পছন্দ"),
  ];
  const [dates, showDates] = useState(false);
  useEffect(()=>{
    if(!quick && destination==="map"){
      const draft=sessionStorage.getItem("map-plan")
      if(draft){set(JSON.parse(draft));showDates(true);go(4)}
      else set(defaults())
    }
  },[quick,destination])
  const values = [
      loc(p.origin),
      p.destinations.map(loc).join(", ") || loc(""),
      dates
        ? [p.start, p.end]
            .map(
              (x) =>
                x &&
                new Date(x + "T00:00").toLocaleDateString(bn ? "bn" : "en-GB", {
                  day: "numeric",
                  month: "short",
                }),
            )
            .join(" – ")
        : t("Select dates", "তারিখ বাছুন"),
      p.adults + p.children + t(" travelers", " জন"),
    ],
    cta = t("Generate My AI Trip", "এআই ভ্রমণ তৈরি করুন");
  function open(i: number) {
    go(i);
    msg("");
    dialog.current?.showModal();
  }
  async function generate() {
    if (abort.current) return;
    const ok = z
      .object({
        adults: z.number().int().min(1).max(50),
        children: z.number().int().min(0).max(30),
        budget: z.number().int().positive().max(100000000),
      })
      .safeParse(p);
    if (!ok.success) return msg("Check travelers and budget.");
    const days = (Date.parse(p.end) - Date.parse(p.start)) / 86400000 + 1;
    if (
      !days ||
      p.start < today() ||
      days < Math.max(1, p.destinations.length) ||
      days > 30
    )
      return msg(
        "Choose 1–30 days from today, with at least one day per stop.",
      );
    mark([]);progress("Preparing…");
    msg("");
    abort.current = new AbortController();
    try {
      const payload = JSON.stringify({ ...p, language: bn ? "bn" : "en" });
      if (pending.current?.body !== payload)
        pending.current = { body: payload, key: crypto.randomUUID() };
      const res = await fetch(url + "/ai/generations", {
        method: "POST",
        headers: {
          ...(await headers()),
          "Idempotency-Key": pending.current.key,
        },
        signal: abort.current.signal,
        body: payload,
      });
      if (res.status === 402) throw Error(lowBalance);
      if (!res.ok || !res.body)
        throw Error(
          res.status === 401
            ? "Please log in first."
            : "Check the form or retry in a minute.",
        );
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let text = "",
        trip: (Trip & { wallet: Wallet }) | undefined,
        research;
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        text += part.value;
        const chunks = text.split("\n\n");
        text = chunks.pop()!;
        for (const c of chunks) {
          const e = JSON.parse(c.slice(6));
          if (e.error) throw Error(e.status === 402 ? lowBalance : e.error);
          mark(prev=>[...prev,e.stage]);progress("✓ " + e.stage);
          if (e.trip) trip = e.trip;
          if (e.research) research = e.research;
        }
      }
      if (!trip?.id) throw Error("Incomplete response");
      const saved = trip;
      client.setQueryData(wallet.key, saved.wallet);
      pending.current = null;
      if (research)
        sessionStorage.setItem(
          "research-" + saved.id,
          JSON.stringify(research),
        );
      dialog.current?.close();
      router.push("/trips/" + saved.id);
    } catch (e) {
      msg(
        (e as Error).name === "AbortError" ? "Cancelled" : (e as Error).message,
      );
    } finally {
      abort.current = null;
      void client.invalidateQueries({ queryKey: wallet.key });
      progress("");
    }
  }
  const body = (
    <div className="stack">
      <div className="row">
        <small>
          {t("AI Trip Planner", "এআই প্ল্যানার")} · {step + 1}/5
        </small>
        {quick && (
          <button aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        )}
      </div>
      {stage?<div className="progress-story"><Sparkles/><h2>{t("Building your journey","ভ্রমণ সাজাচ্ছি")}</h2><p>{values[0]} → {values[1]}</p><div className="skeleton"/>{["Destinations","Weather and local services","Travel research","Budget options","Itinerary","Validation"].map(name=><div key={name} className={completed.includes(name)?"done":""}>{completed.includes(name)?"✓ ":"○ "}{name}</div>)}</div>:<>
      <h2>{labels[step]}</h2>
      <div className="chips">
        {labels.map((l, i) => (
          <button
            key={i}
            className={step === i ? "on" : ""}
            onClick={() => go(i)}
          >
            {l}
          </button>
        ))}
      </div>
      {step < 2 && (
        <>
          <b>{values[step]}</b>
          {step === 1 && p.destinations.length > 0 && (
            <div className="chips">
              {p.destinations.map((id) => (
                <button
                  key={id}
                  onClick={() =>
                    change({
                      destinations: p.destinations.filter((k) => k !== id),
                    })
                  }
                >
                  {loc(id)} ×
                </button>
              ))}
            </div>
          )}
          <Location
            key={step}
            origin={!step}
            value={step ? p.destinations.at(-1) || "" : p.origin}
            choose={(id) => {
              if (!step) change({ origin: id });
              else if (!id) change({ destinations: [] });
              else if (
                !p.destinations.includes(id) &&
                p.destinations.length < 5
              )
                change({ destinations: [...p.destinations, id] });
            }}
          />
        </>
      )}
      {step === 2 && (
        <div className="fields">
          {(["start", "end"] as const).map((k) => (
            <label key={k}>
              {k === "start" ? t("Departure", "যাত্রা") : t("Return", "ফেরত")}
              <input
                type="date"
                min={k === "start" ? today() : p.start}
                value={p[k]}
                onChange={(e) => {
                  change({ [k]: e.target.value });
                  showDates(true);
                }}
              />
            </label>
          ))}
        </div>
      )}
      {step === 3 && (
        <div className="fields">
          {(["adults", "children", "budget"] as const).map((k, i) => (
            <label key={k}>
              {
                [
                  t("Adults", "প্রাপ্তবয়স্ক"),
                  t("Children", "শিশু"),
                  t("Budget (BDT)", "বাজেট (টাকা)"),
                ][i]
              }
              <input
                type="number"
                min={k === "children" ? 0 : 1}
                value={p[k] || ""}
                onChange={(e) => change({ [k]: Number(e.target.value) })}
              />
            </label>
          ))}
          <label>
            {t("Budget type", "বাজেটের ধরন")}
            <select
              value={Number(p.individual)}
              onChange={(e) => change({ individual: !!Number(e.target.value) })}
            >
              <option value={0}>{t("Group total", "মোট")}</option>
              <option value={1}>{t("Per person", "জনপ্রতি")}</option>
            </select>
          </label>
        </div>
      )}
      {step === 4 && (
        <>
          <div className="fields">
            {(Object.keys(preferences) as (keyof typeof preferences)[]).map(
              (k, i) => (
                <label key={k}>
                  {
                    [
                      t("Travel style", "ভ্রমণের ধরন"),
                      t("Accommodation", "আবাসন"),
                      t("Transport", "পরিবহন"),
                      t("Food", "খাবার"),
                    ][i]
                  }
                  <select
                    value={p[k]}
                    onChange={(e) => change({ [k]: e.target.value })}
                  >
                    {preferences[k].split(",").map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </label>
              ),
            )}
          </div>
          <p>
            {values[0]} →{" "}
            {p.destinations.length ? values[1] : "Suggest a destination"} ·{" "}
            {p.start} – {p.end} · {values[3]} · {money(p.budget)}{" "}
            {p.individual ? "each" : ""}
          </p>
          <p>
            {demo && "Demo workspace · "}
            {ai
              ? "Gemini · Check all suggestions"
              : "Rule-based preview · AI unavailable"}{" "}
            · {t("Illustrative estimates only", "শুধু আনুমানিক হিসাব")}
          </p>
          {wallet.data && (
            <div className="coin-summary">
              <b>
                {wallet.data.simulated
                  ? t("Demo coins", "ডেমো কয়েন")
                  : t("Coins", "কয়েন")}{" "}
                · {wallet.data.balance}
              </b>
              <span>
                {t("Plan cost", "প্ল্যানের খরচ")} · {wallet.data.price}
              </span>
            </div>
          )}
          {insufficient && (
            <p role="alert" className="warn">
              {lowBalance}
            </p>
          )}
        </>
      )}
      </>}
      {error && (
        <p className="warn" role="alert">
          {error}
        </p>
      )}
      {stage ? (
        <div className="row" role="status">
          <b>{stage}</b>
          <button className="btn" onClick={() => abort.current?.abort()}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="row">
          {step > 0 && (
            <button onClick={() => go(step - 1)}>{t("Back", "পেছনে")}</button>
          )}
          <button
            className="btn ml-auto"
            disabled={step === 4 && !!insufficient}
            onClick={() => (step === 4 ? generate() : go(step + 1))}
          >
            {step === 4
              ? ai
                ? cta
                : t("Generate demo trip", "ডেমো তৈরি করুন")
              : t("Continue", "পরবর্তী")}
            <ArrowRight size={18} />
          </button>
        </div>
      )}
    </div>
  );
  return quick ? (
    <>
      <div className="quick">
        <div className="quick-origin"><button className="quickfield" onClick={()=>open(0)}><Navigation size={20}/><span><b>{labels[0]}</b><span>{values[0]}</span></span></button>
        <button className="gps" aria-label="Detect current location" onClick={()=>{
          const denied=()=>gpsMessage(t("Location unavailable. Select From to search manually.","অবস্থান পাওয়া যায়নি। লিখে খুঁজুন।"))
          if(!navigator.geolocation)return denied()
          gpsMessage(t("Locating…","খুঁজছি…"))
          navigator.geolocation.getCurrentPosition(({coords:c})=>{
          const d=nearest(c.latitude,c.longitude)
          if(Math.hypot(d.lat-c.latitude,d.lon-c.longitude)>.7)return denied()
          set(v=>({...v,origin:d.id}));gpsMessage(t("Nearest area","নিকটবর্তী এলাকা")+" · "+d.name)
          },denied,{timeout:12000})
        }}><LocateFixed size={16}/></button></div>
        {[MapPin,CalendarDays,Users,WalletCards].map((Icon,i)=><button className="quickfield" key={i} onClick={()=>open(Math.min(3,i+1))}><Icon size={21}/><span><b>{i===3?t("Budget","বাজেট"):i===0?t("Destination","গন্তব্য"):labels[i+1]}</b><span>{i===3?money(p.budget):values[i+1]}</span></span></button>)}
        <button className="btn" onClick={()=>open(4)}><Sparkles size={18}/>{t('Plan with AI','এআই প্ল্যান')}</button>
      </div>
      {gpsNote&&<p className="px-6 pb-2" role="status">{gpsNote}</p>}
      <TripPrompt plan={p} review={v=>{set(v);showDates(true);open(4)}}/>
      <dialog ref={dialog} onClose={() => abort.current?.abort()}>
        {body}
      </dialog>
    </>
  ) : (
    <section className="panel narrow planner-page"><TripPrompt plan={p} review={v=>{set(v);showDates(true);go(4)}}/>{body}</section>
  );
}
