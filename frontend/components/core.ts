import data from "../catalog.json";
import landmarks from "../landmarks.json";
import { createClient } from "@supabase/supabase-js";
import { create } from "zustand";
export type Place = (typeof data)[number];
export const places = data.filter((x) => x.type === "destination"),
  areas = data.filter((x) => x.type !== "destination"),
  all = [...places, ...areas.filter((x) => x.type !== "division")];
export const atlasPlaces: Place[] = [...all, ...landmarks]
const indexed = new Map([...data,...atlasPlaces].map(x=>[x.id,x]))
export const get = (id: string):Place => indexed.get(id) ?? places[0];
export type Road={origin:string;destination:string;mode:string;km:number;minutes:number;line:string;retrieved:string}
export type AtlasData={pins:string[];notes:string;roads:Road[]}
export const dhaka = areas.find(
  (x) => x.name === "Dhaka" && x.type === "district",
)!.id;
export const photos: Record<string, string> = {
  "coxs-bazar": "/coxs-bazar.jpg",
  srimangal: "/srimangal.webp",
  "sajek-valley": "/sajek-valley.webp",
  jaflong: "/jaflong.webp",
  bandarban:"/bandarban.webp",rangamati:"/rangamati.webp","tanguar-haor":"/tanguar-haor.webp",sundarbans:"/sundarbans.webp",sylhet:"/sylhet.webp",kuakata:"/kuakata.webp",sonargaon:"/sonargaon.webp",kaptai:"/kaptai.webp",
};
export const useUI = create<{
  bn: boolean;
  dark: boolean;
  favorites: string[];
  email: string;
  demo: boolean;
  ai: boolean;
  booking: boolean;
}>(() => ({
  bn: false,
  dark: false,
  favorites: [],
  email: "",
  demo: true,
  ai: false,
  booking: false,
}));
export function useText() {
  const bn = useUI((s) => s.bn);
  return (a: string, b: string) => (bn ? b : a);
}
export const url =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  host = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const supabase = key && host ? createClient(host, key) : null;
export const auth = supabase?.auth;
export async function headers() {
  let token = (await auth?.getSession())?.data.session?.access_token;
  if (!token) {
    token = localStorage.guest || "guest-" + crypto.randomUUID();
    localStorage.guest = token;
  }
  return {
    "Content-Type": "application/json",
    Authorization: "Bearer " + token,
  };
}
export async function api<T = unknown>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  const res = await fetch(url + path, {
    method,
    headers: await headers(),
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : data.detail?.[0]?.msg || "Request failed",
    );
  return data;
}
export const money = (n: number) =>
  "৳" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const today = (days = 0) =>
  new Date(Date.now() + days * 86400000 + 21600000).toISOString().slice(0, 10);
export function defaults() {
  return {
    origin: dhaka,
    destinations: [] as string[],
    start: today(1),
    end: today(3),
    adults: 2,
    children: 0,
    budget: 15000,
    individual: false,
    language: "en",
    style: "Nature",
    hotel: "Standard",
    transport: "Mixed",
    food: "Local",
  };
}
export type Plan = ReturnType<typeof defaults>;
export type Expense = {
  title: string;
  amount: number;
  category: string;
  date: string;
  notes: string;
  paid_by: string;
  shared: string[];
  weights: number[];
  split: string;
};
export type Trip = {
  pins?:{id:string;name:string;lat:number;lon:number;kind:string;detail:string;parent:string}[];
  atlas?:AtlasData;
  id: string;
  revision: number;
  role: string;
  request: Plan;
  mode: string;
  generated_at: string;
  tier: number;
  itinerary: {
    date: string;
    activities: { title: string; locked: boolean }[];
  }[];
  packing: { title: string; done: boolean }[];
  expenses: Expense[];
  settlements: { payer: string; recipient: string; amount: number }[];
  budgets: {
    name: string;
    total: number;
    remaining: number;
    per_person: number;
    per_day: number;
    breakdown: Record<string, number>;
  }[];
};
export const title = (p: Plan) =>
  p.destinations.map((k) => get(k).name).join(" → ");
export const nearest = (lat: number, lon: number) =>
  areas
    .filter((d) => d.type === "upazila")
    .sort(
      (a, b) =>
        Math.hypot(a.lat - lat, a.lon - lon) -
        Math.hypot(b.lat - lat, b.lon - lon),
    )[0];
export const maps = (query: string) =>
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent(query + ", Bangladesh");
