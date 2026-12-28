"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  Globe2,
  Moon,
  Sun,
  Menu,
  X,
  UserRound,
  Sparkles,
  Compass,
  Map,
  House,
  MessagesSquare,
} from "lucide-react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useUI, useText, api, auth } from "./core";
import { CoinBadge } from "./Coins";
export function Brand() {
  return (
    <Link className="brand" href="/">
      <img alt="" width="46" src="/logo.svg" />
      Vromon<span>AI</span>
    </Link>
  );
}
export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    [open, set] = useState(false),
    { dark, bn, email, demo } = useUI(),
    t = useText(),
    [client] = useState(
      () =>
        new QueryClient({
          defaultOptions: { queries: { retry: false, staleTime: 60000 } },
        }),
    );
  useEffect(() => {
    useUI.setState({
      dark: localStorage.theme === "dark",
      bn: localStorage.lang === "bn",
      favorites: JSON.parse(localStorage.likes || "[]"),
    });
    api<{ demo: boolean; gemini: boolean; booking: boolean }>("/health")
      .then((x) =>
        useUI.setState({ demo: x.demo, ai: x.gemini, booking: x.booking }),
      )
      .catch(() => {});
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/sw.js");
    const sub = auth?.onAuthStateChange((_, s) =>
      useUI.setState({ email: s?.user.email || "" }),
    );
    return () => sub?.data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    set(false);
  }, [path]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.lang = bn ? "bn" : "en";
  }, [dark, bn]);
  const links = [
    ["/", t("Home", "হোম")],
    ["/planner", t("AI Trip Planner", "এআই প্ল্যানার")],
    ["/explore", t("Explore", "ঘুরে দেখুন")],
    ["/hotels", t("Hotels", "হোটেল")],
    ["/transport", t("Transport", "পরিবহন")],
    ["/trips", t("My Trips", "আমার ভ্রমণ")],
    ["/assistant", t("AI Assistant", "এআই সহকারী")],
  ];
  return (
    <QueryClientProvider client={client}>
      <header>
        <div className="wrap bar">
          <Brand />
          <nav className={open ? "shown" : ""}>
            {links.map(([href, text], i) => (
              <Link
                key={href}
                className={path === href ? "active" : ""}
                href={href}
                onClick={() => set(false)}
              >
                {i === 6 && <Sparkles size={16} />}
                {text}
              </Link>
            ))}
            <Link
              className="mobile-account"
              href={email ? "/profile" : "/login"}
            >
              {email ? "Profile" : "Log in"}
            </Link>
          </nav>
          <div className="tools">
            <button
              aria-label="Language"
              onClick={() => {
                localStorage.lang = bn ? "en" : "bn";
                useUI.setState({ bn: !bn });
              }}
            >
              <Globe2 size={18} />
              {bn ? "EN" : "বাংলা"}
            </button>
            <button
              aria-label="Theme"
              onClick={() => {
                localStorage.theme = dark ? "light" : "dark";
                useUI.setState({ dark: !dark });
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <CoinBadge />
            <Link className="btn" href={email ? "/profile" : "/login"}>
              <UserRound size={17} />
              {email ? t("Profile", "প্রোফাইল") : t("Log in", "লগইন")}
            </Link>
            <button
              className="hamb"
              aria-label="Menu"
              onClick={() => set(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>{children}</main>
      <footer>
        <div className="wrap flex flex-wrap items-center gap-5">
          <Brand />
          <span>
            {demo ? "Demo mode · Estimates only" : "Bangladesh · BDT"}
          </span>
          {["favorites", "restaurants", "about", "privacy", "terms"].map(
            (k) => (
              <Link href={"/" + k} key={k}>
                {k}
              </Link>
            ),
          )}
        </div>
      </footer>
      <div className="bottom">
        {[0, 2, 1, 5, 6].map((i, j) => {
          const Icon = [House, Compass, Sparkles, Map, MessagesSquare][j];
          return (
            <Link
              key={i}
              className={path === links[i][0] ? "active" : ""}
              href={links[i][0]}
            >
              <Icon size={19} />
              {links[i][1]}
            </Link>
          );
        })}
      </div>
    </QueryClientProvider>
  );
}
