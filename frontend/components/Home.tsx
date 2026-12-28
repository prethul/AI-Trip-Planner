"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Heart,
  Sparkles,
  Search,
  Pause,
  Play,
} from "lucide-react";
import { places, get, photos, areas, useText, useUI, Place, all } from "./core";
import Planner from "./Planner";
import Train from "./Train";
import dynamic from "next/dynamic";
export const GeoMap = dynamic(() => import("./Map"), {
  ssr: false,
  loading: () => <div className="panel">Loading map…</div>,
});
const featured = Object.keys(photos).map(get),
  slides = [featured[2], featured[1], featured[0], featured[3]];
export function Cards({ items }: { items: Place[] }) {
  const t = useText(),
    likes = useUI((s) => s.favorites);
  return (
    <div className="cards">
      {items.map((d) => {
        const liked = likes.includes(d.id);
        return (
          <article
            key={d.id}
            className={"tile " + (!photos[d.id] ? "plain" : "")}
          >
            <Link href={"/destinations/" + d.id}>
              {photos[d.id] && (
                <img loading="lazy" src={photos[d.id]} alt={d.name} />
              )}
              <div>
                <h3>{t(d.name, d.bn)}</h3>
                <span>
                  <MapPin size={15} />
                  {t(get(d.parent!).name, get(d.parent!).bn)} ·{" "}
                  {d.kind || d.type}
                </span>
              </div>
            </Link>
            <button
              className="circle"
              aria-label={"Favorite " + d.name}
              aria-pressed={liked}
              onClick={() => {
                const favorites = liked
                  ? likes.filter((k) => k !== d.id)
                  : [...likes, d.id];
                localStorage.likes = JSON.stringify(favorites);
                useUI.setState({ favorites });
              }}
            >
              <Heart size={19} fill={liked ? "#ed655e" : "none"} />
            </button>
          </article>
        );
      })}
    </div>
  );
}
export function Home() {
  const t = useText(),
    [i, set] = useState(0),
    [paused, pause] = useState(false),
    d = slides[i];
  useEffect(() => {
    if (!paused && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const timer = setTimeout(() => set((i + 1) % 4), 16000);
      return () => clearTimeout(timer);
    }
  }, [i, paused]);
  return (
    <>
      <section className="hero">
        <img
          className="scene"
          fetchPriority="high"
          src={photos[d.id]}
          key={i}
          alt={d.name}
        />
        <div className="shade" />
        <Train paused={paused} />
        <div className="wrap stage">
          <div className="intro">
            <span className="pill">
              <Sparkles size={16} />
              {t("Your AI travel companion", "আপনার এআই ভ্রমণসঙ্গী")}
            </span>
            <h1>
              {t("Discover Bangladesh.", "বাংলাদেশ আবিষ্কার করুন।")}
              <br />
              <em>{t("Let AI Plan Your Journey.", "পরিকল্পনা করুক এআই।")}</em>
            </h1>
            <p>
              {t(
                "From your current location to your dream destination, plan every detail of your journey with VromonAI.",
                "আপনার বর্তমান অবস্থান থেকে স্বপ্নের গন্তব্য পর্যন্ত, ভ্রমণের প্রতিটি ধাপ সাজান VromonAI দিয়ে।",
              )}
            </p>
          </div>
          <div className="caption">
            <Link href={"/destinations/" + d.id}>
              <MapPin size={17} />
              {t(d.name, d.bn)}, {t(get(d.parent!).name, get(d.parent!).bn)}
            </Link>
            <button
              className="circle"
              aria-label="Previous photo"
              onClick={() => set((i + 3) % 4)}
            >
              <ChevronLeft />
            </button>
            <button
              className="circle pause-motion"
              aria-label={
                paused
                  ? t("Resume animations", "আবার চালান")
                  : t("Pause animations", "অ্যানিমেশন থামান")
              }
              onClick={() => pause(!paused)}
            >
              {paused ? <Play size={15} /> : <Pause size={15} />}
            </button>
            <button
              className="circle"
              aria-label="Next photo"
              onClick={() => set((i + 1) % 4)}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="dots">
            {slides.map((s, j) => (
              <button
                aria-label={s.name}
                key={j}
                onClick={() => set(j)}
                className={i === j ? "selected" : ""}
              />
            ))}
          </div>
        </div>
      </section>
      <div className="wrap lift">
        <Planner quick />
      </div>
      <section className="wrap collection">
        <div className="row">
          <div>
            <small>{t("Explore Bangladesh", "ঘুরে দেখুন বাংলাদেশ")}</small>
            <h2>{t("Popular destinations", "জনপ্রিয় গন্তব্য")}</h2>
          </div>
          <Link className="more" href="/explore">
            {t("View all", "সব দেখুন")} <ArrowRight size={18} />
          </Link>
        </div>
        <Cards items={featured} />
      </section>
      <section className="wrap collection">
        <small>{t("Trip ideas", "ভ্রমণের ধারণা")}</small>
        <h2>
          {t("Plan around your time and budget", "সময় ও বাজেট অনুযায়ী পরিকল্পনা")}
        </h2>
        <div className="ideas">
          {[
            [
              "student-trip",
              t("Student getaway", "ছাত্রছাত্রীদের ভ্রমণ"),
              t(
                "4 friends · 2 days · ৳8,000 group target",
                "৪ বন্ধু · ২ দিন · মোট বাজেট ৳৮,০০০",
              ),
              "/tea.webp",
            ],
            [
              "weekend-trip",
              t("A weekend by the sea", "সাগরপাড়ে ছুটি"),
              t("Cox’s Bazar · Friday to Saturday", "কক্সবাজার · শুক্র ও শনিবার"),
              photos["coxs-bazar"],
            ],
            [
              "tea-trip",
              t("Tea country escape", "চা বাগানে অবকাশ"),
              t("Srimangal · 3 days in nature", "শ্রীমঙ্গল · প্রকৃতিতে ৩ দিন"),
              photos.srimangal,
            ],
          ].map(([slug, name, detail, image]) => (
            <Link href={"/planner/" + slug} key={slug}>
              <img src={image} loading="lazy" alt="" />
              <div>
                <b>{name}</b>
                <p>{detail}</p>
              </div>
              <ArrowRight size={18} />
            </Link>
          ))}
        </div>
      </section>
      <motion.section
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        className="wrap collection"
      >
        <small>{t("Around the country", "সারা দেশ")}</small>
        <h2>{t("Explore by division", "বিভাগ অনুযায়ী দেখুন")}</h2>
        <div className="chips">
          {areas
            .filter((x) => x.type === "division")
            .map((x) => (
              <Link key={x.id} href={"/explore/" + x.id}>
                {t(x.name, x.bn)}
              </Link>
            ))}
        </div>
        <GeoMap ids={places.map((p) => p.id)} />
      </motion.section>
    </>
  );
}
export function Explore({ division = "", favorites = false }) {
  const likes = useUI((s) => s.favorites),
    t = useText(),
    [query, set] = useState(""),
    [kind, filter] = useState("All");
  const results = (favorites ? likes.map(get) : query ? all : places).filter(
    (x) =>
      (!division || x.parent?.startsWith(division)) &&
      (kind === "All" || x.kind === kind) &&
      [x.name, x.bn, get(x.parent!).name, get(x.parent!).bn]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <div className="wrap page">
      <small>
        8 {t("divisions", "বিভাগ")} · 64 {t("districts", "জেলা")}
      </small>
      <h2>
        {favorites
          ? t("Favorites", "পছন্দের জায়গা")
          : division
            ? get(division).name
            : t("Explore Bangladesh", "ঘুরে দেখুন বাংলাদেশ")}
      </h2>
      <label className="search">
        <Search />
        <input
          placeholder={t(
            "Search destinations, districts or upazilas",
            "গন্তব্য, জেলা বা উপজেলা খুঁজুন",
          )}
          value={query}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="chips">
        {["All", "Nature", "Hills", "Beach", "Forest", "Lake", "Heritage"].map(
          (k) => (
            <button
              className={kind === k ? "on" : ""}
              key={k}
              onClick={() => filter(k)}
            >
              {k}
            </button>
          ),
        )}
      </div>
      <Cards items={results.slice(0, 60)} />
      {!results.length && (
        <p>{t("No destinations yet.", "এখনও কোনো গন্তব্য নেই।")}</p>
      )}
    </div>
  );
}
