"use client";
import { useRef, useState } from "react";
import { api, Trip, useText,photos,get } from "./core";
import { GripVertical, Lock, Unlock, X,Pencil } from "lucide-react";
type Props = { trip: Trip; save: (t: Trip) => void };
export function Itinerary({ trip, save }: Props) {
  const [working, setWorking] = useState(-1),
    [error, msg] = useState("");
  const drag = useRef(-1),
    t = useText(),
    edit = trip.role !== "viewer";
  return (
    <section className="panel stack timeline">
      <small>{t("Daily itinerary", "প্রতিদিনের পরিকল্পনা")}</small>
      {error && <p role="alert">{error}</p>}
      {trip.itinerary.map((day, i) => {
        const items = day.activities,stop=trip.request.destinations[Math.floor(i*trip.request.destinations.length/trip.itinerary.length)];
        function update(next: typeof items) {
          save({
            ...trip,
            itinerary: trip.itinerary.map((d, j) =>
              j === i ? { ...d, activities: next } : d,
            ),
          });
        }
        function move(a: number, b: number) {
          if (
            a === b ||
            !items[a] ||
            !items[b] ||
            items[a].locked ||
            items[b].locked
          )
            return;
          const copy = [...items];
          [copy[a], copy[b]] = [copy[b], copy[a]];
          update(copy);
        }
        return (
          <details open key={day.date}>
            <summary>
              {photos[stop]&&<img src={photos[stop]} loading="lazy" alt=""/>}<span>{t("Day", "দিন")} {i + 1} · {get(stop).name}<time>{day.date}</time></span>
            </summary>
            {edit && (
              <button
                disabled={working !== -1}
                onClick={async () => {
                  if (!confirm("Replace unlocked activities for this day?"))
                    return;
                  msg("");
                  setWorking(i);
                  try {
                    const next = await api<Trip>(
                      "/trips/" +
                        trip.id +
                        "/replan?day=" +
                        i +
                        "&revision=" +
                        trip.revision,
                      {},
                    );
                    save(next);
                  } catch (e) {
                    msg((e as Error).message);
                  } finally {
                    setWorking(-1);
                  }
                }}
              >
                {working === i ? "Planning…" : t("Replan day", "নতুন করে সাজান")}
              </button>
            )}
            {items.map((x, j) => (
              <div
                key={j}
                className="line row"
                draggable={edit && !x.locked}
                onDragStart={() => (drag.current = j)}
                onDragEnd={() => (drag.current = -1)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => move(drag.current, j)}
              >
                {edit && <GripVertical size={15} />}
                <span className="flex-1">{x.title}</span>
                {edit&&!x.locked&&<button aria-label="Edit activity" onClick={()=>{const title=prompt("Activity",x.title)?.trim();if(title&&title.length<=140)update(items.map((v,k)=>k===j?{...v,title}:v))}}><Pencil size={15}/></button>}
                {edit && (
                  <div className="flex gap-3">
                    {j > 0 && !x.locked && !items[j - 1].locked && (
                      <button
                        aria-label="Move up"
                        onClick={() => move(j, j - 1)}
                      >
                        ↑
                      </button>
                    )}
                    <button
                      aria-label={x.locked ? "Unlock" : "Lock"}
                      onClick={() =>
                        update(
                          items.map((y, k) =>
                            j === k ? { ...y, locked: !y.locked } : y,
                          ),
                        )
                      }
                    >
                      {x.locked ? <Lock size={16} /> : <Unlock size={16} />}
                    </button>
                    {!x.locked && (
                      <button
                        aria-label="Remove activity"
                        onClick={() => update(items.filter((_, k) => k !== j))}
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
            {edit && (
              <form
                className="row mt-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = e.currentTarget,
                    title = String(new FormData(f).get("activity")).trim();
                  if (title) {
                    update([...items, { title, locked: false }]);
                    f.reset();
                  }
                }}
              >
                <input
                  required
                  name="activity"
                  placeholder={t("Add activity", "কার্যক্রম যোগ করুন")}
                  maxLength={140}
                />
                <button>{t("Add", "যোগ")}</button>
              </form>
            )}
          </details>
        );
      })}
    </section>
  );
}
export function Checklist({ trip, save }: Props) {
  return (
    <section className="panel stack">
      <h3>Packing checklist</h3>
      {trip.packing.map((x, i) => (
        <label key={i} className="flex gap-3">
          <input
            type="checkbox"
            checked={x.done}
            disabled={trip.role === "viewer"}
            onChange={() =>
              save({
                ...trip,
                packing: trip.packing.map((item, j) =>
                  i === j ? { ...item, done: !x.done } : item,
                ),
              })
            }
          />
          {x.title}
        </label>
      ))}
      {trip.role !== "viewer" && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget,
              title = String(new FormData(f).get("item")).trim();
            if (title) {
              save({
                ...trip,
                packing: [...trip.packing, { title, done: false }],
              });
              f.reset();
            }
          }}
        >
          <input name="item" required placeholder="Custom item" />
          <button>Add</button>
        </form>
      )}
    </section>
  );
}
