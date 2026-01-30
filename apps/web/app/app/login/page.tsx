"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("demo@evalops.local");
  const [password, setPassword] = useState("demo1234");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(process.env.NEXT_PUBLIC_API_BASE_URL + "/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const errorMsg = Array.isArray(body?.detail)
          ? body.detail.map((e: any) => `${e.loc?.join(".") || ""}: ${e.msg || ""}`).join(", ")
          : typeof body?.detail === "string"
          ? body.detail
          : "Login failed";
        setError(errorMsg);
        setLoading(false);
        return;
      }
      const body = await res.json();
      if (typeof window !== "undefined") {
        window.localStorage.setItem("evalops_access_token", body.access_token);
        window.localStorage.setItem("evalops_refresh_token", body.refresh_token);
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("evalops:login"));
      }
      router.push("/app");
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : typeof err === "string" ? err : "Network error";
      setError(errorMsg);
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-xl">
        <h1 className="text-lg font-semibold text-white">Sign in to EvalOps Studio</h1>
        <p className="mt-1 text-xs text-slate-400">
          Use the seeded demo credentials or your own account.
        </p>
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="space-y-1 text-sm">
            <label htmlFor="email" className="block text-slate-200">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              required
            />
          </div>
          <div className="space-y-1 text-sm">
            <label htmlFor="password" className="block text-slate-200">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              required
            />
          </div>
          {error && <p className="text-xs text-red-400">{typeof error === "string" ? error : String(error)}</p>}
          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-60"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}

