"use client";

import { FormEvent, useState } from "react";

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
        <div className="alert alert-error" role="alert">
          Set SVAR_APP_PASSWORD to six digits, SVAR_SESSION_SECRET to a random
          32-character secret, and configure the Supabase URL and server key.
        </div>
      )}
      <label htmlFor="shared-pin">Six-digit shared PIN</label>
      <input
        autoComplete="current-password"
        className="input input-bordered"
        disabled={!configured || busy}
        id="shared-pin"
        inputMode="numeric"
        maxLength={6}
        onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
        pattern="[0-9]{6}"
        required
        type="password"
        value={pin}
      />
      {error && <p className="unlock-error" role="alert">{error}</p>}
      <button
        className="btn btn-primary unlock-submit"
        disabled={!configured || busy || pin.length !== 6}
        type="submit"
      >
        {busy ? "Checking…" : "Open SVAR"}
      </button>
    </form>
  );
}
