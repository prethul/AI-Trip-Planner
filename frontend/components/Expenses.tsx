"use client";
import { useState } from "react";
import { money, Trip, today } from "./core";
export function download(name: string, content: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function minor(s: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(s.trim()))
    throw Error("Enter amounts with up to two decimal places");
  const [a, b = ""] = s.trim().split(".");
  return Number(a) * 100 + Number(b.padEnd(2, "0"));
}
export default function Expenses({
  trip,
  save,
}: {
  trip: Trip;
  save: (t: Trip) => Promise<boolean>;
}) {
  const [split, set] = useState("Equal"),
    [error, msg] = useState("");
  const spent = trip.expenses.reduce((a, e) => a + e.amount, 0);
  const key = "expenses-" + trip.id;
  const [queued, update] = useState<Trip["expenses"]>(() =>
    JSON.parse(localStorage.getItem(key) || "[]"),
  );
  function clear() {
    localStorage.removeItem(key);
    update([]);
  }
  return (
    <section className="panel stack">
      <small>Expenses</small>
      {queued.length > 0 && trip.role !== "viewer" && (
        <div className="panel stack">
          <h3>Queued on this device</h3>
          {queued.map((x, i) => (
            <p key={i}>
              {x.date} · {x.title} · {money(x.amount / 100)} · {x.paid_by} for{" "}
              {x.shared.join(", ")}
            </p>
          ))}
          <button
            onClick={async () => {
              if (
                await save({ ...trip, expenses: [...trip.expenses, ...queued] })
              )
                clear();
            }}
          >
            Import queued expenses
          </button>
          <button
            onClick={() => {
              if (confirm("Discard queued expenses?")) clear();
            }}
          >
            Discard queue
          </button>
        </div>
      )}
      <h2>{money(spent / 100)} spent</h2>
      <p>
        {money(trip.budgets[trip.tier].total - spent / 100)} left against
        estimate
      </p>
      {trip.expenses.map((x, i) => (
        <div className="line row" key={i}>
          <span>
            {x.date} · {x.category} · {x.title} · {x.paid_by} paid{" "}
            {money(x.amount / 100)} for {x.shared.join(", ")} {x.notes}
          </span>
          {trip.role !== "viewer" && (
            <button
              onClick={() =>
                save({
                  ...trip,
                  expenses: trip.expenses.filter((_, j) => j !== i),
                })
              }
            >
              Delete
            </button>
          )}
        </div>
      ))}
      <h3>Settlements</h3>
      {trip.settlements.length
        ? trip.settlements.map((x, i) => (
            <p key={i}>
              {x.payer} → {x.recipient} · {money(x.amount / 100)}
            </p>
          ))
        : "All settled"}
      {trip.role !== "viewer" && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              f = new FormData(form),
              v = (key: string) => String(f.get(key) || "").trim();
            try {
              const amount = minor(v("amount")),
                shared = v("shared")
                  .split(",")
                  .map((s) => s.trim()),
                weights =
                  split === "Equal" ? [] : v("weights").split(",").map(minor);
              if (
                !amount ||
                shared.some((x) => !x) ||
                new Set(shared).size !== shared.length ||
                (split !== "Equal" &&
                  (weights.length !== shared.length ||
                    weights.reduce((a, b) => a + b, 0) !==
                      (split === "Amount" ? amount : 10000)))
              )
                throw Error("Check participant names and split totals.");
              const added = {
                amount,
                shared,
                weights,
                split,
                title: v("title"),
                category: v("category"),
                date: v("date"),
                paid_by: v("payer"),
                notes: v("notes"),
              };
              if (
                await save({ ...trip, expenses: [...trip.expenses, added] })
              ) {
                form.reset();
                set("Equal");
                msg("");
              }
            } catch (e) {
              msg((e as Error).message);
            }
          }}
        >
          <div className="fields">
            <label>
              Expense
              <input required name="title" />
            </label>
            <label>
              Amount (BDT)
              <input required inputMode="decimal" name="amount" />
            </label>
            <label>
              Category
              <select name="category">
                {[
                  "Hotel",
                  "Bus",
                  "Train",
                  "Food",
                  "Activities",
                  "Shopping",
                  "Other",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input type="date" required name="date" defaultValue={today()} />
            </label>
            <label>
              Paid by
              <input name="payer" required />
            </label>
            <label>
              Shared with
              <input required name="shared" placeholder="Ari, Sam, Mina" />
            </label>
            <label>
              Split
              <select value={split} onChange={(e) => set(e.target.value)}>
                {["Equal", "Amount", "Percentage"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            {split !== "Equal" && (
              <label>
                {split} per person
                <input name="weights" placeholder="30, 30, 40" required />
              </label>
            )}
            <label>
              Notes
              <input name="notes" />
            </label>
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="btn">Add expense</button>
        </form>
      )}
      <button
        onClick={() =>
          download(
            "expenses.csv",
            "Date,Category,Expense,Paid by,BDT,Participants,Notes\r\n" +
              trip.expenses
                .map((e) =>
                  [
                    e.date,
                    e.category,
                    e.title,
                    e.paid_by,
                    String(e.amount / 100),
                    e.shared.join(", "),
                    e.notes,
                  ]
                    .map(
                      (s) =>
                        '"' +
                        s.replace(/^[=+@\-\s]/, "'$&").replaceAll('"', '""') +
                        '"',
                    )
                    .join(","),
                )
                .join("\r\n"),
          )
        }
      >
        Download expense CSV
      </button>
    </section>
  );
}
