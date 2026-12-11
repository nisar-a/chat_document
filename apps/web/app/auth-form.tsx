"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Sparkles } from "lucide-react";
import { api } from "@/lib/api";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (mode === "register" && data.password !== data.confirmPassword) { setError("Passwords do not match."); setBusy(false); return; }
    try {
      await api(`/auth/${mode}`, { method: "POST", body: JSON.stringify(data) });
      router.push("/dashboard");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to sign in."); }
    finally { setBusy(false); }
  }
  return <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, background: "radial-gradient(at 20% 20%,#efedff,transparent 45%),#f7f8fc" }}>
    <section className="card" style={{ width: "min(100%,440px)", padding: 36 }}>
      <Link href="/" className="brand" style={{ justifyContent: "center" }}><span className="brand-icon"><Sparkles size={18}/></span><span>DocuMind<span style={{ color: "#6558e9" }}> AI</span></span></Link>
      <h1 style={{ textAlign: "center", fontSize: 27, margin: "28px 0 6px" }}>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
      <p className="muted" style={{ textAlign: "center", margin: "0 0 24px" }}>{mode === "login" ? "Sign in to your private document workspace." : "Start asking better questions of your documents."}</p>
      <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
        {mode === "register" && <label style={{ fontSize: 13, fontWeight: 650 }}>Full name<input className="field" name="name" required maxLength={100} style={{ marginTop: 7 }}/></label>}
        <label style={{ fontSize: 13, fontWeight: 650 }}>Email address<input className="field" type="email" name="email" autoComplete="email" required style={{ marginTop: 7 }}/></label>
        <label style={{ fontSize: 13, fontWeight: 650 }}>Password<div style={{ position: "relative", marginTop: 7 }}><input className="field" type={visible ? "text" : "password"} name="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "register" ? 10 : 1} required/><button type="button" aria-label="Toggle password visibility" onClick={() => setVisible(!visible)} style={{ position: "absolute", right: 12, top: 12, border: 0, background: "transparent", color: "#718096", cursor: "pointer" }}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></label>
        {mode === "register" && <label style={{ fontSize: 13, fontWeight: 650 }}>Confirm password<input className="field" type={visible ? "text" : "password"} name="confirmPassword" minLength={10} required style={{ marginTop: 7 }}/></label>}
        {error && <p role="alert" style={{ margin: 0, color: "#c33b4b", fontSize: 13 }}>{error}</p>}
        <button className="button" disabled={busy} style={{ marginTop: 5 }}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
      </form>
      <p className="muted" style={{ textAlign: "center", fontSize: 14, marginBottom: 0 }}>{mode === "login" ? "New to DocuMind? " : "Already have an account? "}<Link href={mode === "login" ? "/register" : "/login"} style={{ color: "#5145e5", fontWeight: 700 }}>{mode === "login" ? "Create an account" : "Sign in"}</Link></p>
    </section>
  </main>;
}
