"use client";
import { PieChart, Pie, Tooltip } from "recharts";
import { money, Trip } from "./core";
import { download } from "./Expenses";
export default function Budget({
  trip,
  save,
}: {
  trip: Trip;
  save: (t: Trip) => void;
}) {
  const b = trip.budgets[trip.tier],
    data = Object.entries(b.breakdown).map(([k, value], i) => ({
      name: k.replaceAll("_", " "),
      value,
      fill: [
        "#0a7653",
        "#26a691",
        "#ed9f25",
        "#77a5df",
        "#bf76ba",
        "#95b450",
        "#e97853",
      ][i],
    }));
  return (
    <section className="panel stack">
      <small>Illustrative estimate · BDT</small>
      <h2>{money(b.total)}</h2>
      <div className="chips">
        {trip.budgets.map((x, i) => (
          <button
            disabled={trip.role === "viewer"}
            onClick={() => save({ ...trip, tier: i })}
            key={x.name}
            className={trip.tier === i ? "on" : ""}
          >
            {x.name} · {money(x.total)} {x.remaining < 0 && " · Over budget"}
          </button>
        ))}
      </div>
      <p>
        {money(b.per_person)} per traveler · {money(b.per_day)} per day
      </p>
      {b.remaining < 0 ? (
        <p className="warn">
          {money(-b.remaining)} over budget. Try a shorter trip, a closer
          destination or a lower tier.
        </p>
      ) : (
        <b>{money(b.remaining)} remaining</b>
      )}
      <PieChart width={230} height={190} style={{ margin: "auto" }}>
        <Pie
          data={data}
          dataKey="value"
          innerRadius={54}
          outerRadius={88}
          isAnimationActive={false}
        />
        <Tooltip />
      </PieChart>
      {data.map((x) => (
        <div key={x.name} className="row capitalize">
          <span>
            <i
              className="inline-block w-3 h-3 rounded-full mr-2"
              style={{ background: x.fill }}
            />
            {x.name}
          </span>
          <b>{money(x.value)}</b>
        </div>
      ))}
      <p>
        Planning allowances for two people per room, full traveler costs for
        children and a 10% reserve. Transport scales with geographic separation.
        Actual fares, taxes and room rates are unknown.
      </p>
      <button
        onClick={() =>
          download(
            "budget.csv",
            "Category,BDT\n" +
              data.map((x) => x.name + "," + x.value).join("\n") +
              "\nTotal," +
              b.total,
          )
        }
      >
        Download budget CSV
      </button>
    </section>
  );
}
