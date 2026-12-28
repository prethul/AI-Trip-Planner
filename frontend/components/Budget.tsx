"use client";
import { PieChart, Pie, Tooltip,BarChart,Bar,XAxis,ResponsiveContainer,Legend } from "recharts";
import { money, Trip } from "./core";
import {useRef,useEffect} from "react"
import {animate,useReducedMotion} from "motion/react"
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
  const spent=trip.expenses.reduce((a,x)=>a+x.amount,0)/100
  const daily=trip.itinerary.map((day,i)=>({day:"D"+(i+1),Planned:Math.floor(b.total/trip.itinerary.length)+(i<b.total%trip.itinerary.length?1:0),Spent:trip.expenses.filter(x=>x.date===day.date).reduce((a,x)=>a+x.amount,0)/100}))
  const counter=useRef<HTMLHeadingElement>(null),reduce=useReducedMotion()
  useEffect(()=>{if(reduce||!counter.current)return;const control=animate(0,b.total,{duration:.65,onUpdate(v){if(counter.current)counter.current.textContent=money(Math.round(v))}});return ()=>control.stop()},[b.total,reduce])
  return (
    <section className="panel stack finances">
      <small>Illustrative estimate · BDT</small>
      <h2 ref={counter}>{money(b.total)}</h2>
      <p>Budget {money(b.total+b.remaining)} · Spent {money(spent)}</p>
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
      <details className="chart-box"><summary>Budget breakdown</summary><PieChart width={230} height={190} style={{ margin: "auto" }}>
        <Pie
          data={data}
          dataKey="value"
          innerRadius={54}
          outerRadius={88}
          isAnimationActive={!reduce}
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
      </details>
      <details className="chart-box"><summary>Daily spending</summary><p>Even daily allocation vs. recorded spending on trip dates</p>
      <ResponsiveContainer width="100%" height={215}><BarChart data={daily}><XAxis dataKey="day"/><Tooltip/><Legend/><Bar dataKey="Planned" fill="#93a37b" isAnimationActive={!reduce}/><Bar dataKey="Spent" fill="#de9637" isAnimationActive={!reduce}/></BarChart></ResponsiveContainer>
      {daily.map(x=><p key={x.day}>{x.day} · {money(x.Planned)} planned · {money(x.Spent)} spent</p>)}</details>
      {trip.role!=="viewer"&&<form className="stack" onSubmit={e=>{e.preventDefault();save({...trip,request:{...trip.request,budget:Number(new FormData(e.currentTarget).get('amount'))}})}}><label>{trip.request.individual?"Per-person":"Group"} budget (BDT)<input key={trip.request.budget} name="amount" type="number" min={1} max={100000000} required defaultValue={trip.request.budget}/></label><button>Update budget</button></form>}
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
