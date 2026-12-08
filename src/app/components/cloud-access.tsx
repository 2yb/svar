"use client";

import { FormEvent, useEffect, useState } from "react";
import { Cloud, LogIn, LogOut } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { TranslationKey } from "@/lib/translations";

type Translate = (key: TranslationKey) => string;

export function CloudAccess({ t }: { t: Translate }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const supabase = getSupabaseBrowserClient();

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user.email ?? null);
    });
    void supabase.auth.getSession().then(({ data: sessionData, error }) => {
      if (!active) return;
      if (error) {
        console.error("Could not read the Supabase session.", error.name);
      }
      setUserEmail(sessionData.session?.user.email ?? null);
    }).catch((error: unknown) => {
      if (!active) return;
      console.error(
        "Could not read the Supabase session.",
        error instanceof Error ? error.name : "Unknown error",
      );
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    try {
      const result =
        mode === "signIn"
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({ email, password });
      if (result.error) {
        console.error("Supabase authentication failed.", result.error);
        setMessage(result.error.message);
      } else {
        setPassword("");
        setMessage(
          mode === "signIn" ? t("authSuccess") : t("signUpSuccess"),
        );
        if (result.data.session?.user.email) {
          setUserEmail(result.data.session.user.email);
        }
      }
    } catch (error) {
      console.error("Could not reach Supabase authentication.", error);
      setMessage(t("cloudError"));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error("Supabase sign out failed.", error);
        setMessage(error.message);
      } else {
        setUserEmail(null);
        setMessage(t("signOutSuccess"));
      }
    } catch (error) {
      console.error("Could not reach Supabase to sign out.", error);
      setMessage(t("cloudError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel cloud-access-panel">
      <div className="settings-heading">
        <Cloud size={20} />
        <div>
          <h2>{t("cloudAccess")}</h2>
          <p>{t("offlineSaveNote")}</p>
        </div>
      </div>
      {!supabase ? (
        <p className="field-hint">{t("authNotConfigured")}</p>
      ) : userEmail ? (
        <div className="cloud-user-row">
          <span>{userEmail}</span>
          <button
            className="outline-button"
            disabled={busy}
            onClick={() => void signOut()}
          >
            <LogOut size={17} /> {t("signOut")}
          </button>
        </div>
      ) : (
        <form className="cloud-auth-form" onSubmit={(event) => void submit(event)}>
          <label className="field">
            <span>{t("email")}</span>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>{t("password")}</span>
            <input
              type="password"
              autoComplete={mode === "signIn" ? "current-password" : "new-password"}
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <div className="cloud-auth-actions">
            <button className="btn btn-primary primary-button" disabled={busy}>
              <LogIn size={18} />
              {t(mode === "signIn" ? "signIn" : "signUp")}
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() =>
                setMode((current) => current === "signIn" ? "signUp" : "signIn")
              }
            >
              {t(mode === "signIn" ? "signUp" : "signIn")}
            </button>
          </div>
        </form>
      )}
      {message && <p className="auth-message" role="status">{message}</p>}
    </section>
  );
}
