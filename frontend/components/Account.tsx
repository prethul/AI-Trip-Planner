"use client";
import { useState } from "react";
import Notices from "./Notices";
import Link from "next/link";
import { auth, api, useUI } from "./core";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
export function Account({ page }: { page: string }) {
  const [notice, msg] = useState(""),
    { email, demo } = useUI();
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<{ email: string; password: string; name: string }>();
  const reset = page === "forgot-password",
    profile = ["profile", "settings", "auth"].includes(page),
    signup = page === "register";
  if (page === "join")
    return (
      <div className="panel narrow stack">
        <h2>Join this trip</h2>
        <button
          className="btn"
          onClick={() =>
            api<string>("/invitations/accept", {
              token: location.hash.slice(1),
            })
              .then((id) => location.replace("/trips/" + id))
              .catch((e) => msg(e.message))
          }
        >
          Accept invitation
        </button>
        {notice}
      </div>
    );
  return (
    <div className="panel narrow stack">
      <small>VromonAI</small>
      <h2>
        {profile
          ? "Profile"
          : signup
            ? "Create account"
            : reset
              ? "Reset password"
              : "Log in"}
      </h2>
      {!auth ? (
        <>
          <p>
            Supabase sign-in is unavailable.{" "}
            {demo &&
              "Demo trips are linked to this browser. Clearing site data loses access."}
          </p>
          {demo && (
            <Link className="btn" href="/trips">
              Continue as guest
            </Link>
          )}
        </>
      ) : (
        <>
          <p>{email}</p>
          <form
            className="stack"
            onSubmit={handleSubmit(async (data) => {
              const redirectTo = location.origin + "/auth/callback";
              const result = profile
                ? await auth!.updateUser({
                    ...(data.password ? { password: data.password } : {}),
                    ...(data.name ? { data: { name: data.name } } : {}),
                  })
                : reset
                  ? await auth!.resetPasswordForEmail(data.email, {
                      redirectTo,
                    })
                  : signup
                    ? await auth!.signUp({
                        email: data.email,
                        password: data.password,
                        options: { emailRedirectTo: redirectTo },
                      })
                    : await auth!.signInWithPassword({
                        email: data.email,
                        password: data.password,
                      });
              if (result.error) msg(result.error.message);
              else if (profile) msg("Profile updated");
              else if (reset || signup) msg("Check your email for next steps.");
              else location.assign("/trips");
            })}
          >
            {!profile ? (
              <label>
                Email
                <input type="email" required {...register("email")} />
              </label>
            ) : (
              <label>
                Display name
                <input {...register("name")} />
              </label>
            )}
            {!reset && (
              <label>
                {profile ? "New password" : "Password"}
                <input
                  type="password"
                  required={!profile}
                  minLength={8}
                  {...register("password")}
                />
              </label>
            )}
            <button className="btn" disabled={isSubmitting}>
              {profile
                ? "Update profile"
                : reset
                  ? "Send link"
                  : signup
                    ? "Register"
                    : "Log in"}
            </button>
          </form>
          {profile ? (
            <button
              onClick={async () => {
                await auth!.signOut();
                sessionStorage.clear();
                location.assign("/");
              }}
            >
              Sign out
            </button>
          ) : (
            <>
              <button
                onClick={async () => {
                  const { error } = await auth!.signInWithOAuth({
                    provider: "google",
                    options: { redirectTo: location.origin + "/auth/callback" },
                  });
                  if (error) msg(error.message);
                }}
              >
                Continue with Google
              </button>
              <Link href={signup ? "/login" : "/register"}>
                {signup ? "Log in" : "Register"}
              </Link>
              <Link href="/forgot-password">Forgot password?</Link>
            </>
          )}
        </>
      )}
      {notice}
    </div>
  );
}
export function Admin() {
  const { data, error } = useQuery({
    queryKey: ["admin"],
    queryFn: () =>
      api<{
        trips: number;
        owners: number;
        recent_ai_requests: number;
        providers: Record<string, boolean>;
      }>("/admin"),
    gcTime: 0,
  });
  return (
    <div className="panel stack">
      <h2>Operations</h2>
      {data ? (
        <>
          <h3>
            {data.trips} trips Â· {data.owners} owners
          </h3>
          <p>
            {data.recent_ai_requests} planning and chat requests this minute
          </p>
          {Object.entries(data.providers).map(([k, v]) => (
            <div key={k}>
              {k} Â· {String(v)}
            </div>
          ))}
          <Notices />
        </>
      ) : (
        error?.message || "Checking accessâ€¦"
      )}
    </div>
  );
}
