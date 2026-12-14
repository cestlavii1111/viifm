"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function VjGate() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!value || loading) return;
    setLoading(true);
    setError(false);
    try {
      const res = await fetch("/api/vj/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase: value }),
      });
      if (res.ok) {
        // Re-renders page.tsx server-side, which now sees the cookie and
        // shows the panel — no client-side auth state to keep in sync.
        router.refresh();
      } else {
        setError(true);
        setLoading(false);
      }
    } catch {
      setError(true);
      setLoading(false);
    }
  }

  return (
    <main className="ground-night flex min-h-dvh w-full items-center justify-center bg-night px-6 text-glow">
      <form onSubmit={submit} className="w-full max-w-xs">
        <h1 className="type-display mb-8 text-center text-2xl font-bold normal-case">
          vj
        </h1>
        <input
          type="password"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(false);
          }}
          placeholder="passphrase"
          autoFocus
          autoComplete="off"
          className="w-full border border-paper-2/30 bg-transparent px-4 py-3 font-mono text-sm text-glow placeholder:text-paper-2/40 focus:border-screen-blue focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !value}
          className="type-label mt-3 w-full border border-screen-blue bg-transparent px-4 py-3 text-sm text-screen-blue transition-colors hover:bg-screen-blue hover:text-glow disabled:opacity-40"
        >
          {loading ? "checking…" : "unlock"}
        </button>
        {error && (
          <p className="type-meta mt-4 text-center text-signal-red normal-case">
            wrong passphrase
          </p>
        )}
      </form>
    </main>
  );
}
