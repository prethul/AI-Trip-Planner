import { useQuery } from "@tanstack/react-query";
import { api, useText } from "./core";
type Forecast = {
  data: {
    current: {
      temperature_2m: number;
      wind_speed_10m: number;
      weather_code: number;
    };
    daily: {
      time: string[];
      precipitation_probability_max: (number | null)[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
    };
  };
  retrieved_at: string;
};
export default function MapWeather({
  id,
  ask,
}: {
  id: string;
  ask: () => void;
}) {
  const t = useText();
  const q = useQuery({
    queryKey: ["atlas-weather", id],
    queryFn: () =>
      api<Forecast | null>("/weather/forecast?id=" + encodeURIComponent(id)),
    staleTime: 600000,
    refetchInterval: 900000,
  });
  const c = q.data?.data?.current,
    d = q.data?.data?.daily;
  if (q.isPending) return <div className="skeleton" style={{ height: 52 }} />;
  if (!c || !d?.time?.length)
    return <p>{t("Weather unavailable", "আবহাওয়া পাওয়া যায়নি")}</p>;
  const w = c.weather_code;
  const condition =
    w === 0
      ? t("Clear", "পরিষ্কার")
      : w <= 3
        ? t("Cloudy", "মেঘলা")
        : w <= 48
          ? t("Fog", "কুয়াশা")
          : w <= 57
            ? t("Drizzle", "গুঁড়ি বৃষ্টি")
            : w <= 67
              ? t("Rain", "বৃষ্টি")
              : w <= 77
                ? t("Snow", "তুষার")
                : w <= 86
                  ? t("Showers", "বৃষ্টি")
                  : w >= 95
                    ? t("Thunderstorms", "বজ্রঝড়")
                    : "—";
  return (
    <div>
      <b>
        {c.temperature_2m}°C · {condition}
      </b>
      <p>
        {t("Wind", "বাতাস")} {c.wind_speed_10m} km/h ·{" "}
        {t("Rain today", "আজ বৃষ্টি")} {d.precipitation_probability_max[0] ?? "—"}
        %
      </p>
      <details>
        <summary>Open-Meteo · {t("Forecast", "পূর্বাভাস")}</summary>
        {d.time.map((v, i) => (
          <p key={v}>
            {v} · {d.temperature_2m_min[i]}–{d.temperature_2m_max[i]}° ·{" "}
            {d.precipitation_probability_max[i] ?? "—"}%
          </p>
        ))}
      </details>
      {(w >= 95 ||
        d.precipitation_probability_max.some((n) => n != null && n >= 80)) && (
        <button onClick={ask}>
          {t(
            "Storm or high rain chance · Ask AI for alternatives",
            "বৃষ্টি বা ঝড়ের সম্ভাবনা · বিকল্প খুঁজুন",
          )}
        </button>
      )}
    </div>
  );
}
