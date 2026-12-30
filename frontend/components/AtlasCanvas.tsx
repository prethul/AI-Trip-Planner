"use client";
import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { get, useUI, type Road } from "./core";

export type Point = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  kind?: string;
  bn?: string;
  km?: number;
  parent?: string | null;
  detail?: string;
};
export const palette = [
  "#096648",
  "#b5401a",
  "#315eb4",
  "#823f99",
  "#956000",
  "#007482",
];
export function decode(line: string) {
  const points: L.LatLngTuple[] = [];
  let i = 0,
    y = 0,
    x = 0;
  function delta() {
    let n = 0,
      b = 0,
      shift = 0;
    do {
      if (i >= line.length || shift > 30) throw Error();
      b = line.charCodeAt(i++) - 63;
      n |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32);
    return n & 1 ? ~(n >>> 1) : n >>> 1;
  }
  try {
    while (i < line.length) {
      y += delta();
      x += delta();
      if (Math.abs(y) > 9000000 || Math.abs(x) > 18000000) return [];
      points.push([y / 1e5, x / 1e5]);
    }
  } catch {
    return [];
  }
  return points;
}
export const satellite =
  process.env.NEXT_PUBLIC_SATELLITE_TILES &&
  process.env.NEXT_PUBLIC_SATELLITE_CREDIT;
export default function Canvas({
  points,
  stops,
  roads,
  days,
  focus,
  select,
  manual,
  gps,
  layer,
  fit,
  day,
  failed,
  nearby,radius,
}: {
  nearby?:Point;radius:number;
  points: Point[];
  stops: string[];
  roads: (Road | undefined)[];
  days: number[];
  focus?: Point;
  select: (p: Point) => void;
  manual: (lat: number, lon: number) => void;
  gps?: GeolocationCoordinates;
  layer: string;
  fit: number;
  day: number;
  failed: (x: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    [view, update] = useState(0),
    bn = useUI((s) => s.bn);
  const actions = useRef({ manual, select });
  actions.current = { manual, select };
  const key = stops.join(","),
    lines = JSON.stringify(roads),
    colors = days.join(",");
  useEffect(() => {
    const m = L.map(ref.current!, {
      zoomControl: false,
      minZoom: 6,
      maxZoom: 18,
      preferCanvas: false,
    }).setView([23.7, 90.36], 7);
    map.current = m;
    L.control.zoom({ position: "bottomright" }).addTo(m);
    m.on("click", (e) => actions.current.manual(e.latlng.lat, e.latlng.lng));
    m.on("moveend", () => update((v) => v + 1));
    const watch = new ResizeObserver(() => m.invalidateSize());
    watch.observe(ref.current!);
    return () => {
      watch.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const m = map.current!,
      sat = layer === "satellite" && satellite;
    failed(false);
    const tile = L.tileLayer(
      sat
        ? process.env.NEXT_PUBLIC_SATELLITE_TILES!
        : "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 18,
        attribution: sat
          ? process.env.NEXT_PUBLIC_SATELLITE_CREDIT!
          : '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    );
    tile.on("tileerror", () => failed(true)).addTo(m);
    return () => {
      tile.remove();
    };
  }, [layer, failed]);
  useEffect(() => {
    const m = map.current!;
    if (stops.length > 1)
      m.fitBounds(
        L.latLngBounds(
          stops.map((id) => [get(id).lat, get(id).lon] as L.LatLngTuple),
        ),
        { padding: [54, 54], maxZoom: 13 },
      );
    else m.fitBounds([[20.55,88],[26.7,92.75]],{padding:[18,18],maxZoom:7});
  }, [key, fit]);
  useEffect(()=>{
    if(!nearby||focus)return
    const m=map.current!
    const circle=L.circle([nearby.lat,nearby.lon],{radius:radius*1000,interactive:false,weight:1,fillOpacity:.06,color:"#166d53"}).addTo(m)
    m.fitBounds(circle.getBounds(),{padding:[12,12],maxZoom:15})
    return ()=>{circle.remove()}
  },[nearby,radius,focus])
  useEffect(() => {
    if (focus)
      map.current!.setView(
        [focus.lat, focus.lon],
        Math.max(12, map.current!.getZoom()),
      );
  }, [focus]);
  useEffect(() => {
    const m = map.current!,
      group = L.layerGroup().addTo(m);
    const seen = new Set(stops),
      buckets = new Map<string, Point[]>();
    function pin(p: Point, text: string, color: string, priority = 0) {
      const title = (bn ? p.bn : null) || p.name;
      const icon = L.divIcon({
        className: "atlas-marker" + (focus?.id === p.id ? " picked" : ""),
        iconSize: [32, 32],
        html: '<span style="background:' + color + '">' + text + "</span>",
      });
      const label = document.createElement("b");
      label.textContent = title;
      L.marker([p.lat, p.lon], { icon, title, zIndexOffset: priority })
        .bindTooltip(label)
        .on("click", () => actions.current.select(p))
        .addTo(group);
    }
    stops.forEach((id, i) =>
      pin(
        get(id),
        i ? String(i) : "A",
        i ? palette[(days[i - 1] - 1) % 6] : "#132e30",
        1000,
      ),
    );
    for (const p of points) {
      if (seen.has(p.id) || !m.getBounds().pad(0.1).contains([p.lat, p.lon]))
        continue;
      seen.add(p.id);
      const xy = m.project([p.lat, p.lon]),
        k =
          m.getZoom() >= 16 || p.id === focus?.id
            ? p.id
            : Math.floor(xy.x / 90) + ":" + Math.floor(xy.y / 90);
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k)!.push(p);
    }
    for (const list of buckets.values()) {
      const p = list[0];
      if (list.length === 1)
        pin(
          p,
          p.km != null ? "●" : "◆",
          ["hospital", "police", "fire_station", "pharmacy"].includes(
            p.kind || "",
          )
            ? "#b12939"
            : "#08775c",
        );
      else {
        const bounds = L.latLngBounds(
          list.map((x) => [x.lat, x.lon] as L.LatLngTuple),
        );
        L.marker(bounds.getCenter(), {
          title: String(list.length),
          icon: L.divIcon({
            className: "atlas-cluster",
            iconSize: [38, 38],
            html: String(list.length),
          }),
        })
          .on("click", () =>
            m.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 }),
          )
          .addTo(group);
      }
    }
    if (focus && !seen.has(focus.id)) pin(focus, "●", "#096648", 1200);
    return () => {
      group.remove();
    };
  }, [points, key, view, focus, bn, colors]);
  useEffect(() => {
    const m = map.current!,
      group = L.layerGroup().addTo(m);
    roads.forEach((r, i) => {
      if (!r || (day && day !== days[i])) return;
      const coords = decode(r.line);
      if (!coords.length) return;
      L.polyline(coords, {
        weight: 8,
        color: "white",
        opacity: 0.78,
        interactive: false,
      }).addTo(group);
      L.polyline(coords, {
        weight: 5,
        color: palette[(days[i] - 1) % 6],
        className: "atlas-line",
        interactive: false,
      })
        .bindTooltip(r.km + " km")
        .addTo(group);
    });
    if (day && group.getLayers().length)
      m.fitBounds(L.featureGroup(group.getLayers()).getBounds(), {
        padding: [44, 44],
      });
    return () => {
      group.remove();
    };
  }, [lines, colors, day]);
  useEffect(() => {
    if (!gps) return;
    const m = map.current!,
      pt = L.latLng(gps.latitude, gps.longitude);
    const accuracy = L.circle(pt, {
      radius: gps.accuracy,
      color: "#206eed",
      weight: 1,
      interactive: false,
    }).addTo(m);
    const marker = L.marker(pt, {
      interactive: false,
      icon: L.divIcon({ className: "atlas-gps", iconSize: [18, 18] }),
    }).addTo(m);
    m.setView(pt, Math.max(14, m.getZoom()));
    return () => {
      marker.remove();
      accuracy.remove();
    };
  }, [gps]);
  return <div className={"atlas-canvas " + layer} ref={ref} />;
}
