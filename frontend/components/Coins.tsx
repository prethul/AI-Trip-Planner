"use client";
import { useRef } from "react";
import { Coins, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api, useText, useUI } from "./core";

export type Wallet = {
  balance: number;
  price: number;
  welcome: number;
  simulated: boolean;
};
export function useWallet() {
  const { email, demo } = useUI();
  const key = ["coins", email] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: () => api<Wallet>("/coins"),
    enabled: !!email || demo,
    staleTime: 0,
    gcTime: 0,
  });
  return { ...query, key };
}
export function CoinBadge() {
  const { data } = useWallet(),
    t = useText(),
    dialog = useRef<HTMLDialogElement>(null);
  if (!data) return null;
  const { balance, price, welcome, simulated } = data;
  const label = simulated
    ? t("Demo coins", "ডেমো কয়েন")
    : t("My coins", "আমার কয়েন");
  return (
    <>
      <button
        className="coin-badge"
        aria-label={label + " · " + balance}
        onClick={() => dialog.current?.showModal()}
      >
        <Coins size={18} />
        <span aria-live="polite">{balance}</span>
      </button>
      <dialog className="coin-dialog" ref={dialog} aria-label={label}>
        <div className="stack">
          <div className="row">
            <small>{label}</small>
            <button
              aria-label={t("Close", "বন্ধ করুন")}
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
          </div>
          <h2 className="flex items-center gap-3">
            <Coins size={32} color="#df9212" />
            {balance} {t("coins", "কয়েন")}
          </h2>
          <p>
            {simulated
              ? t(
                  "This browser has a separate demo balance.",
                  "এই ব্রাউজারে আলাদা ডেমো ব্যালেন্স রয়েছে।",
                )
              : t(
                  "Your first sign-in includes a one-time gift.",
                  "প্রথমবার লগইন করলে একবারই ফ্রি কয়েন পাবেন।",
                )}
          </p>
          <div className="row line">
            {t("Welcome bonus", "স্বাগত বোনাস")}
            <b>+{welcome}</b>
          </div>
          {price > 0 ? (
            <>
              <div className="row line">
                {simulated
                  ? t("Per demo plan", "প্রতি ডেমো প্ল্যান")
                  : t("Per AI plan", "প্রতি এআই প্ল্যান")}
                <b>−{price}</b>
              </div>
              <p>
                {t("Plans remaining", "আরও প্ল্যান করা যাবে")} ·{" "}
                {Math.floor(balance / price)}
              </p>
            </>
          ) : (
            <p>
              {t(
                "Demo plans are free for signed-in users.",
                "লগইন করা ব্যবহারকারীদের জন্য ডেমো প্ল্যান ফ্রি।",
              )}
            </p>
          )}
          <p>
            {t(
              "Only successfully saved new plans use coins. Editing an existing trip is free.",
              "নতুন প্ল্যান সফলভাবে সেভ হলেই কয়েন কাটবে। আগের প্ল্যান সম্পাদনা করা ফ্রি।",
            )}
          </p>
        </div>
      </dialog>
    </>
  );
}
