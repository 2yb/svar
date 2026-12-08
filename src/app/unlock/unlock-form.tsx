"use client";

import { FormEvent, useState } from "react";

export default function UnlockForm({ configured }: { configured: boolean }) {
  const [password, setPassword] = useState("");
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
        body: JSON.stringify({ password }),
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
      console.error("Could not submit the shared password.", requestError);
      setError("Connection failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="unlock-form" onSubmit={submit}>
      {!configured && (
        <div className="alert alert-error" role="alert">
          Server setup is incomplete. Configure SVAR_APP_PASSWORD and
          SVAR_SESSION_SECRET before unlocking.
        </div>
      )}
      <label htmlFor="shared-password">Shared password</label>
      <input
        autoComplete="current-password"
        className="input input-bordered"
        disabled={!configured || busy}
        id="shared-password"
        onChange={(event) => setPassword(event.target.value)}
        required
        type="password"
        value={password}
      />
      {error && <p className="unlock-error" role="alert">{error}</p>}
      <button
        className="btn btn-primary unlock-submit"
        disabled={!configured || busy || password.length === 0}
        type="submit"
      >
        {busy ? "Checking…" : "Open SVAR"}
      </button>
    </form>
  );
}
