"use client";

import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import { FileText, LoaderCircle, Search, Trash2, UploadCloud } from "lucide-react";
import { Workspace } from "@/components/Workspace";
import { api, formatBytes } from "@/lib/api";

type Doc = { _id: string; originalName: string; fileSize: number; status: string; updatedAt: string; mimeType: string };
type Version = { versionNumber: number; status: string; isCurrent: boolean; createdAt: string };
export default function Documents() {
  const [items, setItems] = useState<Doc[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [versions, setVersions] = useState<Record<string, Version[]>>({});
  const [openVersions, setOpenVersions] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const refresh = useCallback(() => api<{ documents: Doc[] }>("/documents").then(({ documents }) => setItems(documents)).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load documents.")), []);
  useEffect(() => { void refresh(); }, [refresh]);
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    setBusy(true); setError("");
    try {
      for (const file of files) {
        const form = new FormData(); form.append("file", file);
        await api("/documents/upload", { method: "POST", body: form });
      }
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Upload failed."); }
    finally { setBusy(false); if (inputRef.current) inputRef.current.value = ""; }
  }
  async function remove(id: string) {
    if (!confirm("Delete this document and its indexed content?")) return;
    try { await api(`/documents/${id}`, { method: "DELETE" }); await refresh(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Deletion failed."); }
  }
  async function replace(event: ChangeEvent<HTMLInputElement>, id: string) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true); setError("");
    try {
      const form = new FormData(); form.append("file", file);
      await api(`/documents/${id}/replace`, { method: "POST", body: form });
      await refresh();
      const result = await api<{ versions: Version[] }>(`/documents/${id}/versions`);
      setVersions((current) => ({ ...current, [id]: result.versions }));
      setOpenVersions(id);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Replacement failed."); }
    finally { setBusy(false); event.target.value = ""; }
  }
  async function toggleVersions(id: string) {
    if (openVersions === id) { setOpenVersions(null); return; }
    setOpenVersions(id);
    if (versions[id]) return;
    try {
      const result = await api<{ versions: Version[] }>(`/documents/${id}/versions`);
      setVersions((current) => ({ ...current, [id]: result.versions }));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load versions."); }
  }
  const visible = items.filter((item) => item.originalName.toLowerCase().includes(query.toLowerCase()));
  return <Workspace title="My documents"><main className="content">
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14 }}><div><h1 style={{ margin: 0, fontSize: 29, letterSpacing: -1 }}>Document library</h1><p className="muted">Your private source of knowledge.</p></div><button className="button" onClick={() => inputRef.current?.click()} disabled={busy}>{busy ? <LoaderCircle size={17} className="spin"/> : <UploadCloud size={17}/>} Upload documents</button><input ref={inputRef} type="file" multiple accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown" onChange={upload} hidden/></div>
    <div className="card" style={{ padding: 20, marginTop: 24 }}><div style={{ position: "relative", maxWidth: 380 }}><Search size={16} style={{ position: "absolute", left: 12, top: 13, color: "#8993a5" }}/><input className="field" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search documents…" style={{ paddingLeft: 38 }}/></div>
      {error && <p role="alert" style={{ color: "#bd3447" }}>{error}</p>}
      <div style={{ marginTop: 15 }}>{visible.map((item) => <div key={item._id} style={{ borderBottom: "1px solid #edf0f5" }}>
        <article style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", padding: "16px 3px" }}><span className="brand-icon" style={{ background: "#f0efff", color: "#5145e5" }}><FileText size={18}/></span><div style={{ flex: 1, minWidth: 150 }}><div style={{ fontWeight: 650, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{item.originalName}</div><div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{formatBytes(item.fileSize)} · {new Date(item.updatedAt).toLocaleDateString()}</div></div><span style={{ fontSize: 12, fontWeight: 700, color: item.status === "COMPLETED" ? "#25805b" : item.status === "FAILED" ? "#b83245" : "#966619", background: item.status === "COMPLETED" ? "#e9f7ef" : "#fff5dc", padding: "6px 9px", borderRadius: 20 }}>{item.status.toLowerCase()}</span>{item.status === "COMPLETED" && <a className="button secondary" href={`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/documents/${item._id}/preview`} target="_blank" rel="noreferrer">Preview</a>}<button className="button secondary" onClick={() => void toggleVersions(item._id)}>Versions</button><label className="button secondary" style={{ cursor: busy ? "not-allowed" : "pointer" }}>Replace<input type="file" accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown" onChange={(event) => void replace(event, item._id)} disabled={busy} hidden/></label><button aria-label={`Delete ${item.originalName}`} onClick={() => void remove(item._id)} style={{ border: 0, background: "transparent", color: "#8993a5", cursor: "pointer" }}><Trash2 size={17}/></button></article>
        {openVersions === item._id && <div style={{ padding: "0 0 14px 52px" }}>{(versions[item._id] ?? []).length ? versions[item._id]!.map((version) => <div key={version.versionNumber} className="muted" style={{ fontSize: 12, padding: "6px 0" }}>Version {version.versionNumber} · {version.status.toLowerCase()} · {version.isCurrent ? "Current" : "Previous"}</div>) : <div className="muted" style={{ fontSize: 12 }}>Loading version history…</div>}</div>}
      </div>)}
      {!visible.length && <div style={{ textAlign: "center", padding: 50 }}><UploadCloud size={30} color="#8993a5"/><p className="muted">{items.length ? "No files match your search." : "Upload PDF, DOCX, TXT, or Markdown documents to get started."}</p></div>}
    </div>
    </div>
    <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>Files are private to your account. Processing may take a little while; only completed documents can be searched.</p>
  </main></Workspace>;
}
