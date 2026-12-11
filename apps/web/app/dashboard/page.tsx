"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, FileText, Plus, Sparkles } from "lucide-react";
import { Workspace } from "@/components/Workspace";
import { api, formatBytes } from "@/lib/api";

type Doc = { _id: string; originalName: string; fileSize: number; status: string; updatedAt: string };
export default function Dashboard() {
  const [docs, setDocs] = useState<Doc[]>([]);
  useEffect(() => { api<{ documents: Doc[] }>("/documents").then((value) => setDocs(value.documents)).catch(() => undefined); }, []);
  const complete = docs.filter((doc) => doc.status === "COMPLETED").length;
  return <Workspace title="Overview"><main className="content">
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}><div><h1 style={{ fontSize: 30, margin: 0, letterSpacing: -1 }}>Your knowledge, at a glance.</h1><p className="muted">Pick up where you left off or add something new.</p></div><Link className="button" href="/documents"><Plus size={17}/> Add documents</Link></div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 16, marginTop: 27 }}>{[
      ["Documents", String(docs.length), "Across your private library"],
      ["Ready to search", String(complete), "Processed and searchable"],
      ["In progress", String(docs.filter((doc) => ["UPLOADED", "PROCESSING"].includes(doc.status)).length), "Preparing your files"],
    ].map(([title, value, note]) => <div className="card" key={title} style={{ padding: 22 }}><div className="muted" style={{ fontSize: 13 }}>{title}</div><div style={{ fontSize: 30, fontWeight: 750, marginTop: 8 }}>{value}</div><div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{note}</div></div>)}</div>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(250px,.8fr)", gap: 18, marginTop: 20 }}>
      <section className="card" style={{ padding: 22 }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><h2 style={{ fontSize: 18, margin: 0 }}>Recent documents</h2><Link href="/documents" className="muted" style={{ fontSize: 13 }}>View library <ArrowRight size={13} style={{ display: "inline" }}/></Link></div>{docs.length ? docs.slice(0, 5).map((doc) => <div key={doc._id} style={{ display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid #eff1f5", padding: "15px 0" }}><span className="brand-icon" style={{ background: "#f0efff", color: "#5145e5" }}><FileText size={17}/></span><div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 650, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{doc.originalName}</div><div className="muted" style={{ fontSize: 12 }}>{formatBytes(doc.fileSize)}</div></div><span className="muted" style={{ fontSize: 12 }}>{doc.status.toLowerCase()}</span></div>) : <div style={{ padding: "38px 10px", textAlign: "center" }}><FileText size={26} color="#9aa3b3"/><p className="muted">Your library is ready for its first document.</p><Link className="button" href="/documents">Upload a file</Link></div>}</section>
      <section className="card" style={{ padding: 22, background: "linear-gradient(145deg,#fff,#f4f2ff)" }}><div className="brand-icon"><Sparkles size={18}/></div><h2 style={{ fontSize: 19 }}>Ask your documents</h2><p className="muted" style={{ lineHeight: 1.6 }}>Get grounded answers with page references and excerpts from your files.</p><Link className="button" href="/chat">Open AI workspace <ArrowRight size={16}/></Link><div style={{ fontSize: 12, marginTop: 18, color: "#718096" }}>Questions are searched only across your processed documents.</div></section>
    </div>
  </main></Workspace>;
}
