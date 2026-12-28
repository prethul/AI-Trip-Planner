"use client";
import { useRef, useEffect, useState } from "react";
import { get, nearest } from "./core";
import L from "leaflet";
export default function GeoMap({
  ids,
  onPick,active,onSelect,
}: {
  ids: string[];active?:string;onSelect?:(id:string)=>void;
  onPick?: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    [tracking, set] = useState(false),
    [error, msg] = useState("");
  const [unavailable,tiles]=useState(false)
  const key = ids.join(",");
  useEffect(() => {
    const m = L.map(ref.current!, { scrollWheelZoom: false });
    map.current = m;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).on("tileerror",()=>tiles(true)).addTo(m);
    const points = key.split(",").map((id) => {
      const d = get(id),
        p = L.latLng(d.lat, d.lon);
      const a = document.createElement("a");
      a.href = "/destinations/" + d.id;
      a.textContent = d.name;
      const marker=L.marker(p,{title:d.name,icon:L.divIcon({className:"landmark-pin",iconSize:[26,32],iconAnchor:[13,32],html:'<span></span>'})}).addTo(m)
      marker.getElement()?.setAttribute("data-place",id)
      if(onSelect)marker.on("click",()=>onSelect(id))
      else marker.bindPopup(a)
      return p;
    });
    m.fitBounds(L.latLngBounds(points), { maxZoom: 12, padding: [25, 25] });
    if (onPick)
      m.on("click", (e) => onPick(nearest(e.latlng.lat, e.latlng.lng).id));
    return () => {
      m.remove();
      map.current = null;
    };
  }, [key, onPick,onSelect]);
  useEffect(()=>{
   if(!active||!map.current)return
   const m=map.current,d=get(active)
   m.getContainer().querySelectorAll<HTMLElement>("[data-place]").forEach(el=>el.classList.toggle("active-pin",el.dataset.place===active))
   m.panInside([d.lat,d.lon],{padding:[45,45],animate:!matchMedia("(prefers-reduced-motion: reduce)").matches})
  },[active,key]);
  useEffect(() => {
    if (!tracking || !map.current) return;
    const m = map.current;
    let pin: L.CircleMarker | undefined;
    const id = navigator.geolocation.watchPosition(
      ({ coords: c }) => {
        const p = L.latLng(c.latitude, c.longitude);
        pin?.remove();
        pin = L.circleMarker(p, { fillOpacity: 1, color: "#2677fa" }).addTo(m);
        m.panTo(p);
      },
      () => {
        set(false);
        msg("Location unavailable. Select manually.");
      },
    );
    return () => {
      navigator.geolocation.clearWatch(id);
      pin?.remove();
    };
  }, [tracking, key, onPick]);
  return (
    <div className="mapbox">
      <div ref={ref} style={{ height: 360, borderRadius: 18, zIndex: 0 }} />
      <div className="chips">
        <button
          onClick={() => {
            msg("");
            if (!navigator.geolocation) return msg("GPS unavailable");
            set(!tracking);
          }}
        >
          {tracking ? "Stop tracking" : "Track my location"}
        </button>
        <button onClick={() => ref.current?.requestFullscreen()}>
          Fullscreen
        </button>
        {error}{unavailable&&<p>Some map tiles are unavailable. <a href={"https://www.google.com/maps/search/?api=1&query="+get(active||ids[0]).lat+","+get(active||ids[0]).lon}>Open in Google Maps ↗</a></p>}
      </div>
    </div>
  );
}
