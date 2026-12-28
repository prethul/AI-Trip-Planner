"use client";
import { useState, useEffect } from "react";
import { api, today, money } from "./core";
type Result = {
  provider: string;
  available: boolean;
  total_poisha: number | null;
  source_url: string;
  retrieved_at: string;
  expires_at: string;
};
export default function Offers({
  places,
}: {
  places: { id: string; displayName: { text: string } }[];
}) {
  const [pending, wait] = useState(false),
    [message, msg] = useState(""),
    [results, set] = useState<Record<string, Result>>({}),
    [max, limit] = useState(0),
    [nights, count] = useState(1);
  useEffect(() => {
    if (!Object.keys(results).length) return;
    const timer = setInterval(() => {
      if (
        Object.values(results).some(
          (x) => Date.parse(x.expires_at) <= Date.now(),
        )
      ) {
        set({});
        msg("Confirmation expired. Check again.");
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [results]);
  return (
    <form
      className="stack"
      onChange={() => {
        set({});
        msg("");
      }}
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const check_in = String(form.get("check_in")),
          check_out = String(form.get("check_out"));
        count((Date.parse(check_out) - Date.parse(check_in)) / 86400000);
        limit(Number(form.get("max")));
        wait(true);
        set({});
        try {
          const data = await api<Record<string, Result> | null>(
            "/hotels/availability",
            {
              check_in,
              check_out,
              guests: Number(form.get("guests")),
              rooms: Number(form.get("rooms")),
              place_ids: places.map((x) => x.id),
            },
          );
          if (!data || !Object.keys(data).length)
            msg(
              "No confirmed offers. Contact the hotel to confirm current pricing and availability.",
            );
          else {
            set(data);
            msg("Group quotes for selected dates. Reconfirm before travel.");
          }
        } catch (e) {
          msg((e as Error).message);
        } finally {
          wait(false);
        }
      }}
    >
      <fieldset disabled={pending} className="fields">
        <label>
          Check in
          <input
            name="check_in"
            type="date"
            defaultValue={today(1)}
            min={today()}
            required
          />
        </label>
        <label>
          Check out
          <input
            name="check_out"
            type="date"
            defaultValue={today(2)}
            min={today(1)}
            required
          />
        </label>
        <label>
          Guests
          <input
            type="number"
            name="guests"
            defaultValue={2}
            min={1}
            required
          />
        </label>
        <label>
          Rooms
          <input type="number" name="rooms" defaultValue={1} min={1} required />
        </label>
        <label>
          Max per night · group (BDT)
          <input type="range" min="0" max="50000" step="500" name="max" value={max} onChange={e=>limit(+e.target.value)} /><span>{max?money(max):'Any price'}</span>
        </label>
      </fieldset>
      <button disabled={pending} className="btn">
        {pending ? "Checking…" : "Check partner rates"}
      </button>
      {message}
      {places.map((x) => {
        const r = results[x.id];
        if (!r || Date.parse(r.expires_at) <= Date.now()) return null;
        return (
          <div key={x.id}>
            <b>{x.displayName.text}</b> ·{" "}
            {r.available ? "Available" : "Unavailable"} ·{" "}
            {r.total_poisha
              ? money(r.total_poisha / 100) +
                " total · " +
                money(r.total_poisha / 100 / nights) +
                " average per night" +
                (max && r.total_poisha > max * 100 * nights
                  ? " · Above limit"
                  : "")
              : "Price unavailable"}{" "}
            <a href={r.source_url}>
              {r.provider} · {r.retrieved_at}
            </a>
          </div>
        );
      })}
    </form>
  );
}
