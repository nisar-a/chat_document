"use client";

import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Workspace } from "@/components/Workspace";
import { api } from "@/lib/api";

export default function SettingsPage() {
  const [email, setEmail] = useState("");
  useEffect(() => { api<{ user: { email: string } }>("/auth/me").then(({ user }) => setEmail(user.email)).catch(() => undefined); }, []);
  return <Workspace title="Settings"><main className="content"><h1 style={{ margin: 0, fontSize: 29 }}>Settings</h1><p className="muted">Manage your account and privacy.</p><section className="card" style={{ maxWidth: 650, padding: 24, marginTop: 25 }}><h2 style={{ fontSize: 17, marginTop: 0 }}>Account</h2><label className="muted" style={{ fontSize: 13 }}>Email address<input className="field" value={email} readOnly style={{ marginTop: 7 }}/></label><div style={{ marginTop: 22, padding: 16, borderRadius: 10, background: "#f5f4ff", color: "#5046ae", fontSize: 13, lineHeight: 1.6 }}><LockKeyhole size={16} style={{ display: "inline", marginRight: 7 }}/>Your documents and conversations are scoped to your account. Account deletion is not yet available in this initial release.</div></section></main></Workspace>;
}
