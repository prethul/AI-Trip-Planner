"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { all, get, dhaka, api, maps, useText, useUI } from "./core";
import { Location } from "./Planner";
import Offers from "./Offers";
import {Listing,ListingInfo,ListingModal} from './Listing'
import {ServiceMap} from './ServiceMap'
import {TrainFront,MapPin,Bus,Ship,Footprints,Car,Hotel,ArrowDown,SlidersHorizontal,X} from "lucide-react"
import {useRef} from 'react'
type Data = {
  retrieved_at: string;
  data: {
    places?: Listing[];
    routes?: {
      distanceMeters: number;
      duration: string;
      warnings?: string[];polyline?:{encodedPolyline?:string};
    }[];
  };
};
export function Services({
  page,
  id = "coxs-bazar",
  from = dhaka,
}: {
  page: string;
  id?: string;
  from?: string;
}) {
  const t = useText(),
    route = page === "transport";
  const [dest, set] = useState(id),
    [origin, start] = useState(from),
    [kind, filter] = useState(
      page === "restaurants"
        ? "restaurant"
        : page === "emergency"
          ? "hospital"
          : route
            ? "DRIVE"
            : "hotel",
    ),
    [radius, range] = useState(10000),
    [rating, min] = useState(0),
    [compare, select] = useState<string[]>([]),
    [only, show] = useState(false);
  const [selected,inspect]=useState<Listing>(),[index,routeIndex]=useState(0),[openOnly,toggle]=useState(false),[mode,pick]=useState("Bus")
  const sheet=useRef<HTMLDialogElement>(null)
  function choose(k:string){set(k);select([]);show(false);routeIndex(0);inspect(undefined)}
  const { data, isPending, error } = useQuery({
    queryKey: ["search", origin, dest, kind, radius],
    queryFn: () =>
      route
        ? api<Data | null>("/maps/routes", {
            origin,
            destination: dest,
            mode: kind,
          })
        : api<Data | null>(
            "/places/nearby?id=" + dest + "&kind=" + kind + "&radius=" + radius,
          ),
    gcTime: 0,
  });
  const d = get(dest),
    o = get(origin),
    hotels = kind.includes("hotel");
  const url = route
    ? "https://www.google.com/maps/dir/?api=1&origin=" +
      o.lat +
      "," +
      o.lon +
      "&destination=" +
      d.lat +
      "," +
      d.lon +
      "&travelmode=" +
      (kind === "WALK" ? "walking" : "driving")
    : maps(kind.replaceAll("_", " ") + " near " + d.name);
  const booking = useUI((s) => s.booking);
  const rows =
    data?.data.places?.filter(
      (x) => (!openOnly||x.currentOpeningHours?.openNow===true)&&(x.rating || 0) >= rating && (!only || compare.includes(x.id)),
    ) || [];
  const filters=<>
      <small>{t("Local guide", "স্থানীয় গাইড")}</small>
      <h2>
        {route
          ? t("Transport", "পরিবহন")
          : page === "emergency"
            ? t("Nearby services", "জরুরি সেবা")
            : hotels
              ? t("Find hotels", "হোটেল খুঁজুন")
              : t("Find places", "জায়গা খুঁজুন")}
      </h2>
      {route && (
        <label>
          From
          <select value={origin} onChange={(e) => start(e.target.value)}>
            {all.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.type}
              </option>
            ))}
          </select>
        </label>
      )}
      <details>
        <summary>
          {t("Location", "অবস্থান")} · {t(d.name, d.bn)} ▾
        </summary>
        <Location
          value={dest}
          choose={(k) => {
            set(k);
            select([]);
            show(false);
          }}
          origin
        />
      </details>
      </>;
 const filterControls=<><div className="fields">
        <label>
          {t("Type", "ধরন")}
          <select
            value={kind}
            onChange={(e) => {
              routeIndex(0);filter(e.target.value);
              select([]);
              show(false);
            }}
          >
            {(route
              ? ["DRIVE", "WALK"]
              : [
                  "hotel",
                  "resort_hotel",
                  "restaurant",
                  "tourist_attraction",
                  "train_station",
                  "hospital",
                  "pharmacy",
                  "police",
                ]
            ).map((x) => (
              <option key={x} value={x}>
                {x.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        {!route && (
          <>
            <label>
              Radius
              <select
                value={radius}
                onChange={(e) => {
                  range(+e.target.value);
                  show(false);
                  select([]);
                }}
              >
                {[1, 5, 10, 20, 50].map((k) => (
                  <option key={k} value={k * 1000}>
                    {k} km
                  </option>
                ))}
              </select>
            </label>
            <label>
              Minimum rating
              <select value={rating} onChange={(e) => min(+e.target.value)}>
                {[0, 3, 4, 4.5].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      {!route&&<label className="flex gap-2"><input type="checkbox" checked={openOnly} onChange={e=>toggle(e.target.checked)}/>Open now</label>}</>
  return (<div className="service-split"><section className="panel stack service-list">
  {filters}
  <div className="wide-filters">{filterControls}</div>
  <button className="filter-button" onClick={()=>sheet.current?.showModal()}><SlidersHorizontal size={17}/>Filters</button>
  <dialog ref={sheet} className="filter-sheet"><div className="stack"><div className="row"><h3>Filters</h3><button onClick={()=>sheet.current?.close()} aria-label="Close filters"><X/></button></div>{filterControls}<button className="btn" onClick={()=>sheet.current?.close()}>Show results</button></div></dialog>
  {route&&<div className="journey-path">
  <div className="chips">{["Bus","Train","Launch","Ferry","CNG","Rickshaw","Local boat"].map(k=><button key={k} className={mode===k?"on":""} onClick={()=>pick(k)}>{k}</button>)}</div>
  <div><MapPin/>{o.name}</div><ArrowDown/>
  <a href={maps(mode+" boarding point near "+o.name)}>Find departure point ↗</a><ArrowDown/>
  <div>{mode==="Train"?<TrainFront/>:["Launch","Ferry","Local boat"].includes(mode)?<Ship/>:mode==="Bus"?<Bus/>:<Car/>}{mode} · confirm with operator</div><ArrowDown/>
  <a href={maps(mode+" stop near "+d.name)}>Find arrival point ↗</a><ArrowDown/>
  <div><Hotel/>{d.name} · <a href={"/hotels/"+dest}>Find a stay</a></div>
  <p className="flex gap-2">{kind==="WALK"?<Footprints/>:<Car/>} Route preview covers {kind==="WALK"?"walking":"driving"} between area markers only.</p>
  </div>}
      {hotels && (
        <p>Contact the hotel to confirm current pricing and availability.</p>
      )}
      {route && (
        <p>
          Fares, schedules and ticket inventory unavailable.{" "}
          <a
            href="https://eticket.railway.gov.bd/"
            target="_blank"
            rel="noreferrer"
          >
            Bangladesh Railway ↗
          </a>
        </p>
      )}
      <a href={url} target="_blank" rel="noreferrer">
        {t("Open in Google Maps", "গুগল ম্যাপে দেখুন")} ↗
      </a>
      {isPending ? (
        <div className="skeleton" aria-label="Checking provider"/>
      ) : error ? (
        error.message
      ) : !data ? (
        t(
          "Provider data unavailable. Use the map link above.",
          "তথ্য পাওয়া যায়নি। উপরের ম্যাপ লিংক ব্যবহার করুন।",
        )
      ) : (
        <>
          <b>Google Maps · {data.retrieved_at}</b>
          {route && !data.data.routes?.length && "No supported route"}
          {data.data.routes?.map((r, i) => (
            <button key={i} className={index===i?"chosen-route":""} onClick={()=>routeIndex(i)}>
              Route {i + 1} · {r.distanceMeters / 1000} km ·{" "}
              {Math.ceil(parseInt(r.duration) / 60)} min {r.warnings?.join(" ")}
            </button>
          ))}
          {compare.length > 0 && (
            <button onClick={() => show(!only)}>
              {only ? "Show all" : "Compare selected (" + compare.length + ")"}
            </button>
          )}
          {!route && !rows.length && "No matching places"}
          {hotels && booking && rows.length > 0 && (
            <Offers key={rows.map((x) => x.id).join(",")} places={rows} />
          )}
          <div className={only?"fields":"listing-grid"}>
            {rows.map((x) => (
              <div className="panel stack" key={x.id}>
                <ListingInfo item={x} center={d} hotels={hotels}/>
                <span>Google Maps · {data.retrieved_at}</span>
                <button onClick={()=>inspect(x)}>View details ↗</button>
                {!only && (
                  <button
                    disabled={!compare.includes(x.id) && compare.length === 4}
                    onClick={() =>
                      select(
                        compare.includes(x.id)
                          ? compare.filter((k) => k !== x.id)
                          : [...compare, x.id],
                      )
                    }
                  >
                    {compare.includes(x.id)
                      ? "Remove from comparison"
                      : "+ Compare"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
    <ServiceMap dest={dest} origin={route?origin:undefined} results={rows} select={inspect} choose={choose} line={data?.data.routes?.[index]?.polyline?.encodedPolyline}/>
    {selected&&<ListingModal item={selected} center={d} hotels={hotels} close={()=>inspect(undefined)}/>}</div>
  );
}
type WeatherData = {
  retrieved_at: string;
  data: {
    current: {
      temperature_2m: number;
      relative_humidity_2m: number;
      wind_speed_10m: number;
    };
    daily: {
      time: string[];
      precipitation_probability_max: number[];
      temperature_2m_max: number[];
      sunrise: string[];
      sunset: string[];
    };
  };
};
export function Weather({ id }: { id: string }) {
  const { data, isPending } = useQuery({
    queryKey: ["weather", id],
    queryFn: () => api<WeatherData | null>("/weather/forecast?id=" + id),
  });
  const c = data?.data.current,
    d = data?.data.daily;
  return (
    <section className="panel stack">
      <h3>Weather · {get(id).name}</h3>
      {isPending ? (
        "Checking forecast…"
      ) : !c || !d ? (
        "Forecast unavailable"
      ) : (
        <>
          <b>
            {c.temperature_2m} °C · {c.relative_humidity_2m}% humidity ·{" "}
            {c.wind_speed_10m} km/h wind
          </b>
          {d.time.map((x, i) => (
            <p key={x}>
              {x} · {d.temperature_2m_max[i]} °C ·{" "}
              {d.precipitation_probability_max[i]}% rain ·{" "}
              {d.sunrise[i].slice(-5)} – {d.sunset[i].slice(-5)}{" "}
              {d.precipitation_probability_max[i] >= 60 &&
                "· Consider an indoor alternative"}
            </p>
          ))}
          <a href="https://open-meteo.com/">Open-Meteo · {data.retrieved_at}</a>
        </>
      )}
      <p>
        Forecasts may change. Check access and current{" "}
        <a href="https://bmd.gov.bd/">
          Bangladesh Meteorological Department notices
        </a>{" "}
        before travel.
      </p>
    </section>
  );
}
export {Assistant} from "./Assistant"
