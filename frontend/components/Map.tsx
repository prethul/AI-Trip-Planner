"use client";
import { useRef, useEffect, useState } from "react";
import { get, nearest } from "./core";
import L from "leaflet";
export default function GeoMap({
  ids,
  onPick,
}: {
  ids: string[];
  onPick?: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    [tracking, set] = useState(false),
    [error, msg] = useState("");
  const key = ids.join(",");
  useEffect(() => {
    const m = L.map(ref.current!, { scrollWheelZoom: false });
    map.current = m;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 18,
    }).addTo(m);
    const points = key.split(",").map((id) => {
      const d = get(id),
        p = L.latLng(d.lat, d.lon);
      const a = document.createElement("a");
      a.href = "/destinations/" + d.id;
      a.textContent = d.name;
      L.circleMarker(p, {
        radius: 9,
        color: "white",
        fillColor: "#047655",
        fillOpacity: 1,
      })
        .bindPopup(a)
        .addTo(m);
      return p;
    });
    m.fitBounds(L.latLngBounds(points), { maxZoom: 12, padding: [25, 25] });
    if (onPick)
      m.on("click", (e) => onPick(nearest(e.latlng.lat, e.latlng.lng).id));
    return () => {
      m.remove();
      map.current = null;
    };
  }, [key, onPick]);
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
        {error}
      </div>
    </div>
  );
}
