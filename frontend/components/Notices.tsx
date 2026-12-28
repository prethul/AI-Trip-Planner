"use client";
import { useState } from "react";
import { api, get, places, areas, today, useText } from "./core";
import { useQuery } from "@tanstack/react-query";
type Notice = {
  id: string;
  area: string;
  message: string;
  expires: string;
  source_url: string;
  created_at: string;
};
export default function Notices({ id }: { id?: string }) {
  const [error, msg] = useState(""),
    t = useText();
  const { data, refetch, isPending } = useQuery({
    queryKey: ["notices", id],
    queryFn: () =>
      api<Notice[]>("/travel-advisories" + (id ? "?id=" + id : "")),
  });
  return (
    <div className="panel stack">
      <h3>{t("Travel notices", "ভ্রমণ বিজ্ঞপ্তি")}</h3>
      {!id && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            try {
              await api(
                "/admin/advisories",
                Object.fromEntries(new FormData(form)),
              );
              form.reset();
              msg("");
              refetch();
            } catch (e) {
              msg((e as Error).message);
            }
          }}
        >
          <label>
            Area
            <select name="area">
              {[...places, ...areas].map((x) => (
                <option value={x.id} key={x.id}>
                  {x.name} · {x.type}
                </option>
              ))}
            </select>
          </label>
          <label>
            Government source
            <input type="url" name="source_url" required />
          </label>
          <label>
            Notice summary
            <textarea name="message" required minLength={5} />
          </label>
          <label>
            Expires in Dhaka
            <input name="expires" type="date" required min={today()} />
          </label>
          <button className="btn">Publish reviewed notice</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {data?.map((n) => (
        <div className="stack" key={n.id}>
          <b>
            {get(n.area).name} · through {n.expires}
          </b>
          <p>{n.message}</p>
          <a href={n.source_url} rel="noreferrer" target="_blank">
            Government source · recorded {n.created_at.slice(0, 10)}
          </a>
          {!id && (
            <button
              onClick={() =>
                api("/admin/advisories/" + n.id, undefined, "DELETE")
                  .then(() => refetch())
                  .catch((e) => msg(e.message))
              }
            >
              Withdraw
            </button>
          )}
        </div>
      ))}
      {isPending
        ? "Checking notices…"
        : !data?.length &&
          t(
            "No current notice available here. Confirm local restrictions independently.",
            "হালনাগাদ বিজ্ঞপ্তি পাওয়া যায়নি। স্থানীয় বিধিনিষেধ নিশ্চিত করুন।",
          )}
    </div>
  );
}
