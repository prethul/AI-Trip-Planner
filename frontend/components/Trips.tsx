"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import Notices from "./Notices";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { api, Trip, title, get, money, useText, useUI, supabase } from "./core";
import {photos} from "./core"
import {PanelLeftClose,PanelLeftOpen,LayoutDashboard,Route,Map,Hotel,Bus,Utensils,Wallet,Receipt,CloudSun,ListChecks,Users,Sparkles,HeartPulse,ArrowUpRight} from 'lucide-react'
import {TripMap} from './TripMap'
import Atlas from "./AtlasLoader"
import { Assistant, Services, Weather } from "./Services";
import { Checklist, Itinerary } from "./Itinerary";
import Expenses, { download } from "./Expenses";
const Budget = dynamic(() => import("./Budget"), { ssr: false });
export function Trips() {
  const t = useText(),
    email = useUI((s) => s.email);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["trips", email],
    queryFn: () => api<Trip[]>("/trips"),
    staleTime: 0,
    gcTime: 0,
  });
  const [notice, msg] = useState("");
  return (
    <>
      <div className="row">
        <h2>{t("My trips", "আমার ভ্রমণ")}</h2>
        <Link href="/planner" className="btn">
          {t("Plan a trip", "পরিকল্পনা করুন")}
        </Link>
      </div>
      {isPending ? (
        "Loading…"
      ) : error ? (
        error.message
      ) : !data?.length ? (
        <div className="panel">Your saved plans will appear here.</div>
      ) : (
        data.map((x) => (
          <section className="panel saved-trip" key={x.id}>{photos[x.request.destinations[0]]&&<img loading="lazy" src={photos[x.request.destinations[0]]} alt=""/>}
            <small>
              {x.mode} · {x.role}
            </small>
            <Link href={"/trips/" + x.id}>
              <h3>{title(x.request)}</h3>
            </Link>
            <p>
              {x.request.start} – {x.request.end} ·{" "}
              {money(x.budgets[x.tier].total)} estimated
            </p>
            <div className="chips">
              <Link href={"/trips/" + x.id}>Open trip</Link>
              <button
                onClick={() =>
                  api("/trips/" + x.id + "/duplicate", {})
                    .then(() => refetch())
                    .catch((e) => msg(e.message))
                }
              >
                Duplicate
              </button>
              {x.role === "owner" && (
                <button
                  onClick={async () => {
                    if (confirm("Delete this trip and all revisions?"))
                      try {
                        await api("/trips/" + x.id, undefined, "DELETE");
                        localStorage.removeItem("offline-" + x.id);
                        refetch();
                      } catch (e) {
                        msg((e as Error).message);
                      }
                  }}
                >
                  Delete
                </button>
              )}
            </div>
          </section>
        ))
      )}
      {notice}
    </>
  );
}
function Group({ trip }: { trip: Trip }) {
  const [link, set] = useState(""),
    [error, msg] = useState("");
  const path = "/trips/" + trip.id;
  const { data, refetch } = useQuery({
    queryKey: ["members", trip.id],
    queryFn: () => api<{ uid: string; role: string }[]>(path + "/members"),
    enabled: trip.role === "owner",
  });
  return (
    <section className="panel stack">
      <h3>Group access · {trip.role}</h3>
      {trip.role === "owner" && (
        <>
          <p>
            Anyone with the link can redeem it once within 24 hours. Members can
            see the full trip including expenses.
          </p>
          <div className="chips">
            {["editor", "viewer"].map((role) => (
              <button
                key={role}
                onClick={() =>
                  api<string>(path + "/invite?role=" + role, {})
                    .then((token) => set(location.origin + "/join#" + token))
                    .catch((e) => msg(e.message))
                }
              >
                Invite {role}
              </button>
            ))}
          </div>
          {link && (
            <input
              aria-label="Invite link"
              readOnly
              onFocus={(e) => e.target.select()}
              value={link}
            />
          )}
          {data?.map((m) => (
            <div className="row" key={m.uid}>
              {m.uid.slice(0, 12)} · {m.role}
              <button
                onClick={() =>
                  api(path + "/members/" + m.uid, undefined, "DELETE")
                    .then(() => refetch())
                    .catch((e) => msg(e.message))
                }
              >
                Revoke
              </button>
            </div>
          ))}
          {error}
        </>
      )}
    </section>
  );
}
function calendar(trip: Trip) {
  const esc = (s: string) =>
    s
      .replaceAll("\\", "\\\\")
      .replace(/([,;])/g, "\\$1")
      .replace(/[\r\n]+/g, "\\n");
  const stamp =
    new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  download(
    "trip.ics",
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//VromonAI//BD//EN",
      ...trip.itinerary.flatMap((d, i) => [
        "BEGIN:VEVENT",
        "UID:" + trip.id + "-" + i + "@vromonai",
        "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + d.date.replaceAll("-", ""),
        "SUMMARY:" + esc(title(trip.request)),
        "DESCRIPTION:" + esc(d.activities.map((x) => x.title).join("\n")),
        "END:VEVENT",
      ]),
      "END:VCALENDAR",
      "",
    ].join("\r\n"),
  );
}
export function Dashboard({
  id,
  tab = "overview",
}: {
  id: string;
  tab?: string;
}) {
  const [collapsed,fold]=useState(false),[trip, set] = useState<Trip>(),
    [prev, undo] = useState<Trip>(),
    [notice, msg] = useState(""),
    [busy, wait] = useState(false),
    [research, show] = useState<{
      summary: string;
      sources: string[];
      retrieved_at: string;
    }>();
  const path = "/trips/" + id;
  useEffect(() => {
    let alive = true;
    api<Trip>(path)
      .then((x) => {
        if (alive) set(x);
      })
      .catch((e) => msg(e.message));
    show(JSON.parse(sessionStorage.getItem("research-" + id) || "null"));
    const live = supabase
      ?.channel("trip-" + id)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "trips",
          filter: "id=eq." + id,
        },
        () => {
          api<Trip>(path)
            .then((fresh) => {
              if (alive)
                set((current) =>
                  current && current.revision >= fresh.revision
                    ? current
                    : fresh,
                );
            })
            .catch((e) => msg(e.message));
        },
      )
      .subscribe();
    return () => {
      alive = false;
      if (live) supabase?.removeChannel(live);
    };
  }, [path, id]);
  if (!trip) return notice?<p>{notice}</p>:<div className="skeleton" aria-label="Loading trip"/>;
  const p = trip.request,
    d = p.destinations[0],
    overview = tab === "overview";
  async function save(next: Trip) {
    if (busy || !trip) return false;
    wait(true);
    msg("");
    try {
      const updated = await api<Trip>(
        path + "?revision=" + trip.revision,
        next,
        "PATCH",
      );
      undo(trip);
      set(updated);
      return true;
    } catch (e) {
      msg((e as Error).message);
      return false;
    } finally {
      wait(false);
    }
  }
  return (
    <div className={"workspace"+(collapsed?" compact":"")}>
    <div className="trip-head" style={photos[d]?{backgroundImage:"linear-gradient(90deg,#012b22dc,#06251e33),url("+photos[d]+")"}:undefined}>
      <small>
        {trip.mode} · {trip.role} · revision {trip.revision}
      </small>
      <h2>{title(p)}</h2>
      <p>
        {get(p.origin).name} → {title(p)} · {p.start} – {p.end} ·{" "}
        {p.adults + p.children} travelers ·{" "}
        {money(p.budget * (p.individual ? p.adults + p.children : 1))} budget
      </p>
      </div>
      <aside className="trip-nav">
      <button className="collapse" aria-label={collapsed?"Expand trip menu":"Collapse trip menu"} onClick={()=>fold(!collapsed)}>{collapsed?<PanelLeftOpen/>:<><PanelLeftClose/> Trip menu</>}</button>
        {[
          "overview",
          "itinerary",
          "map",
          "hotels",
          "transport",
          "restaurants",
          "budget",
          "expenses",
          "weather",
          "checklist",
          "group",
          "assistant",
          "emergency",
        ].map((k,i) => {const Icon=[LayoutDashboard,Route,Map,Hotel,Bus,Utensils,Wallet,Receipt,CloudSun,ListChecks,Users,Sparkles,HeartPulse][i];return <Link key={k} className={"capitalize "+(k===tab?"on":"")} aria-label={k} title={k} href={path+"/"+k}><Icon size={18}/><span>{k}</span></Link>})}
        {prev && prev.revision === trip.revision - 1 && (
          <button onClick={() => save(prev)}>Undo</button>
        )}
      </aside><div className="trip-body">
      {notice && (
        <p role="alert" className="warn">
          {notice}
        </p>
      )}
      {overview && (
        <>
          <p className="warn">
            Draft only. Access restrictions, schedules, lodging, travel times
            and opening hours require confirmation. Generated{" "}
            {trip.generated_at.slice(0, 10)}.
          </p>
          <details className="export-tools"><summary>Export or save offline</summary><div className="chips">
            <button onClick={() => window.print()}>Print / PDF</button>
            <button onClick={() => calendar(trip)}>Calendar</button>
            <button
              onClick={() =>
                download("trip.json", JSON.stringify(trip, null, 2))
              }
            >
              Export trip
            </button>
            <button
              onClick={async () => {
                const destinations=[p.origin,...p.destinations].map(get)
                let pins:unknown[]=trip.pins||[]
                try {
                  if(!pins.length&&trip.atlas?.pins.length)pins=await api<unknown[]>("/maps/pins",trip.atlas.pins)
                  localStorage.setItem("offline-" + id, JSON.stringify({...trip,destinations,pins}));
                } catch {
                  msg("Could not save the copy. Check connectivity and device storage.")
                  return
                }
                msg(
                  "Offline snapshot stored on this device. Visit /offline.html to read or remove it.",
                );
              }}
            >
              Save offline copy
            </button>
            <a href="/offline.html">Offline copies</a>
          </div></details>
          {research && (
            <section className="panel stack">
              <h3>Gemini research · unverified</h3>
              <p>{research.summary}</p>
              {research.sources.map((s, i) => (
                <a key={i} href={s}>
                  Source {i + 1} ↗
                </a>
              ))}
              {research.retrieved_at}
            </section>
          )}
        </>
      )}
      <div className={overview ? "work-columns" : ""}>
        <div>
          {(overview || tab === "itinerary") && (
            <Itinerary trip={trip} save={save} />
          )}
          {(overview || tab === "checklist") && (
            <Checklist trip={trip} save={save} />
          )}
          {tab === "expenses" && <Expenses trip={trip} save={save} />}
          {tab === "group" && <Group trip={trip} />}
          {["hotels", "restaurants", "transport", "emergency"].includes(
            tab,
          ) && <Services page={tab} id={d} from={p.origin} />}
          {tab === "assistant" && (
            <Assistant
              plan={p}
              apply={
                trip.role === "viewer"
                  ? undefined
                  : (request) => save({ ...trip, request })
              }
            />
          )}
        </div>
        <div>
          {tab==="map" && <Atlas key={trip.revision} trip={trip} save={save}/>}
          {overview && (
            <TripMap plan={p}/>
          )}
          {(overview || tab === "budget") && <Budget trip={trip} save={save} />}
          {overview&&<details className="subpanel"><summary>Ask your assistant <Sparkles size={16}/></summary><Assistant plan={p} apply={trip.role==="viewer"?undefined:request=>save({...trip,request})}/></details>}
          {overview?<details className="subpanel"><summary>Weather forecast <CloudSun size={16}/></summary><Weather id={d}/></details>:tab==="weather"&&<Weather id={d}/>}
          {overview&&<Link className="subpanel more" href={path+"/transport"}>Route options <ArrowUpRight size={16}/></Link>}
          {overview && p.destinations.map((k) => <Notices key={k} id={k} />)}
        </div>
      </div>
    </div></div>
  );
}
