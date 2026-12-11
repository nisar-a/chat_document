"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { api } from "@/lib/api";

export function Workspace({ title, children }: { title: string; children: React.ReactNode }) {
  const router = useRouter();
  const [name, setName] = useState("");
  useEffect(() => {
    api<{ user: { name: string } }>("/auth/me")
      .then(({ user }) => setName(user.name))
      .catch(() => router.replace("/login"));
  }, [router]);
  return <div className="shell"><Sidebar/><div className="main"><header className="topbar"><strong>{title}</strong><span className="muted" style={{ fontSize: 14 }}>{name ? `Welcome, ${name}` : "Loading your workspace…"}</span></header>{children}</div></div>;
}
