"use client";

import { FormEvent, useState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";

export default function UnlockForm({ configured }: { configured: boolean }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/access/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Could not unlock the app. Try again.";
        setError(message);
        return;
      }
      window.location.replace("/");
    } catch (requestError) {
      console.error("Could not submit the shared PIN.", requestError);
      setError("Connection failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="unlock-form" onSubmit={submit}>
      {!configured && (
        <div className="unlock-config-alert alert alert-error" role="alert">
          Set SVAR_APP_PASSWORD to six digits, SVAR_SESSION_SECRET to a random
          32-character secret, and configure the Supabase URL and server key.
        </div>
      )}
      <label className="unlock-pin-label" htmlFor="shared-pin">
        Six-digit PIN
      </label>
      <div className="unlock-pin-control">
        <input
          autoComplete="current-password"
          aria-describedby="shared-pin-hint"
          className="unlock-pin-input"
          disabled={!configured || busy}
          id="shared-pin"
          inputMode="numeric"
          maxLength={6}
          onChange={(event) =>
            setPin(event.target.value.replace(/[^0-9]/g, "").slice(0, 6))
          }
          pattern="[0-9]{6}"
          placeholder="Enter PIN"
          required
          type="password"
          value={pin}
        />
        <span className="unlock-pin-count" aria-live="polite">
          {pin.length}/6
        </span>
      </div>
      <p className="unlock-pin-hint" id="shared-pin-hint">
        Enter the six digits you use for this app.
      </p>
      {error && <p className="unlock-error" role="alert">{error}</p>}
      <button
        className="btn btn-primary unlock-submit"
        disabled={!configured || busy || pin.length !== 6}
        type="submit"
      >
        <span>{busy ? "Checking your PIN…" : "Unlock my space"}</span>
        {busy
          ? <LoaderCircle aria-hidden="true" className="unlock-spinner" size={19} />
          : <ArrowRight aria-hidden="true" size={19} />}
      </button>
    </form>
  );
}
