"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, LayoutDashboard, LogOut, MessageSquare, Settings, Sparkles } from "lucide-react";
import { api } from "@/lib/api";

const links = [
  { href: "/dashboard", title: "Overview", Icon: LayoutDashboard },
  { href: "/documents", title: "My documents", Icon: BookOpen },
  { href: "/chat", title: "AI workspace", Icon: Sparkles },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/");
  }
  return <aside className="sidebar">
    <Link href="/" className="brand"><span className="brand-icon"><Sparkles size={18}/></span><span>DocuMind<span style={{ color: "#6558e9" }}> AI</span></span></Link>
    <nav className="nav">{links.map(({ href, title, Icon }) => <Link className={pathname === href ? "active" : ""} href={href} key={href}><Icon size={18}/><span>{title}</span></Link>)}<Link href="/settings" className={pathname === "/settings" ? "active" : ""}><Settings size={18}/><span>Settings</span></Link></nav>
    <button className="nav sidebar-foot" style={{ marginTop: "auto", border: 0, background: "transparent", textAlign: "left", cursor: "pointer", color: "#718096" }} onClick={logout}><LogOut size={18}/> Sign out</button>
  </aside>;
}
