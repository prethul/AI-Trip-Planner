"use client";
import Link from "next/link";
import Notices from "./Notices";
import { Explore, GeoMap } from "./Home";
import { Dashboard, Trips } from "./Trips";
import { Account, Admin } from "./Account";
import { Services, Assistant, Weather } from "./Services";
import Planner from "./Planner";
import Atlas from "./AtlasLoader";
import { atlasPlaces, get, maps, photos, useText } from "./core";
export default function Pages({ path }: { path: string[] }) {
  const [page, id, tab] = path,
    t = useText();
  if (page === "explore" || page === "favorites")
    return <Explore division={id} favorites={page === "favorites"} />;
  if(page==="map") return <div className="wrap map-page"><Atlas/></div>
  function content() {
    switch (page) {
      case "planner":
        return <Planner destination={id} />;
      case "trips":
      case "dashboard":
        return id ? <Dashboard id={id} tab={tab} /> : <Trips />;
      case "hotels":
      case "transport":
      case "restaurants":
        return <Services page={page} id={id} />;
      case "admin":
        return <Admin />;
      case "assistant":
        return <Assistant />;
      case "destinations": {
        const d = atlasPlaces.find((x) => x.id === id);
        if (!d) return "Location not found";
        return (
          <>
            <small>
              {get(d.parent!).name} · {d.kind || d.type}
            </small>
            <h2>{t(d.name, d.bn)}</h2>
            <div className="columns">
              <div>
                {photos[id] && (
                  <img
                    className="w-full rounded-2xl"
                    src={photos[id]} style={{viewTransitionName:"photo-"+id}}
                    alt={d.name}
                  />
                )}
                <section className="panel stack">
                  <h3>{t("Places to research", "দর্শনীয় স্থান")}</h3>
                  {d.spots?.map((s) => (
                    <a href={maps(s + " " + d.name)} key={s}>
                      {s} ↗
                    </a>
                  ))}
                  <p>
                    {t(
                      "Confirm local access, permissions, fees and opening times before travel. Map points are approximate.",
                      "ভ্রমণের আগে অনুমতি, ফি এবং সময়সূচি নিশ্চিত করুন। মানচিত্রের অবস্থান আনুমানিক।",
                    )}
                  </p>
                  <Link href={"/planner/" + id} className="btn">
                    {t("Plan this trip", "পরিকল্পনা করুন")}
                  </Link>
                  <Link href={"/hotels/" + id}>Hotels</Link>
                  <Link href={"/restaurants/" + id}>Restaurants</Link>
                  <Link href={"/transport/" + id}>Transport</Link>
                </section>
              </div>
              <div>
                <GeoMap ids={[id]} />
                <Notices id={id} />
                <Weather id={id} />
              </div>
            </div>
          </>
        );
      }
      case "about":
        return (
          <div className="panel stack">
            <h2>About VromonAI</h2>
            <p>
              A bilingual planner for Bangladesh. Catalog points are
              approximate. Check permissions locally before visiting.
            </p>
            <a href="https://github.com/open-admin-data/bangladesh-administrative-divisions">
              Administrative data · Open Admin Data, adapted under CC BY 4.0
            </a>
            <h3>Photography</h3>
            <p>
              Photographs from Wikimedia Commons, cropped for display and
              compressed where applicable. All use <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> except Kuakata beach (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>) and Kaptai Lake of Rangamati (<a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>).
            </p>
            {[
              ["Sajek Valley 00.jpg", "Ahnaf010"],
["Bandarban Bangladesh.jpg","RafidAlvi"],["Rangamati kaptai lake.jpg","Ferdous"],["The Sundarbans Mangrove Forest.jpg","MAhmadS17"],["Sonargaon panam city.jpg","সাবিনা আক্তার"],["Tanguar Haor Houseboat.jpg","Ahnaf Tahmid Manan"],["Sylhet Keen Bridge.jpg","Ahbab999"],["Kaptai Lake of Rangamati.jpg","Mahjuja Islam"],["Kuakata beach.jpg","Sparkle24"],
              ["Sreemangal tea garden 2017-08-20.jpg", "Mar11"],
              ["Tea garden , shrimangal.jpg", "Asikul Islam Himel"],
              ["Cox's Bazar Sea Beach Sunset.jpg", "Prashun12"],
              ["Jaflong sylhet.jpg", "Ferdous"],
            ].map(([name, author]) => (
              <a
                key={name}
                href={
                  "https://commons.wikimedia.org/wiki/File:" +
                  encodeURIComponent(name.replaceAll(" ", "_"))
                }
              >
                {name} · {author}
              </a>
            ))}
          </div>
        );
      case "privacy":
        return (
          <div className="panel stack">
            <h2>Privacy</h2>GPS is optional. Nearest-area matching happens on
            your device. The map tile provider can infer the area in view.
            Nearby search sends a rounded search center to this server. GPS tracking stops when you leave the map. Routing providers receive selected stops. Map notes, saved pins and routes are visible to trip members.
            Travel preferences and selected areas go to the server and
            configured travel providers. Gemini processes assistant prompts and
            planning context when enabled. Saved trips include revision history
            and expenses accessible to members. Owners can delete trips under My
            Trips. Private map bookmarks are stored under your account or guest ID. Device favorites and optional offline copies are device-local and
            remain visible to anyone using the browser. Remove snapshots in
            Offline copies.
          </div>
        );
      case "terms":
        return (
          <div className="panel stack">
            <h2>Terms</h2>Planning estimates are illustrative. Verify transport,
            lodging, restrictions and advisories with the operator and local
            authorities. No bookings or payments are made. Only share
            information you have permission to use.
          </div>
        );
      default:
        return <Account page={page} />;
    }
  }
  return <div className="wrap page">{content()}</div>;
}
