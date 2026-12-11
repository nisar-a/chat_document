"use client";

import { FormEvent, useEffect, useState } from "react";
import { BookOpen, LoaderCircle, Plus, Send, Sparkles } from "lucide-react";
import { Workspace } from "@/components/Workspace";
import { api } from "@/lib/api";

type Citation = { ref: string; document: string; pageNumber?: number; content: string; chunkId: string };
type Message = { id?: string; role: "user" | "assistant"; content: string; citations?: Citation[] };
type Conversation = { _id: string; title: string };
export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState("");
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { api<{ conversations: Conversation[] }>("/chat/conversations").then(({ conversations: values }) => setConversations(values)).catch(() => undefined); }, []);
  async function selectConversation(id: string) {
    setConversationId(id);
    try { const result = await api<{ messages: Message[] }>(`/chat/conversations/${id}`); setMessages(result.messages); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load conversation."); }
  }
  async function send(event?: FormEvent, suggested?: string) {
    event?.preventDefault();
    const text = suggested ?? question.trim();
    if (!text || busy) return;
    setError(""); setBusy(true); setQuestion("");
    setMessages((old) => [...old, { role: "user", content: text }]);
    try {
      const result = await api<{ conversationId: string; message: Message }>("/chat", { method: "POST", body: JSON.stringify({ question: text, ...(conversationId ? { conversationId } : {}) }) });
      setConversationId(result.conversationId);
      setMessages((old) => [...old, result.message]);
      const history = await api<{ conversations: Conversation[] }>("/chat/conversations");
      setConversations(history.conversations);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to answer that question."); }
    finally { setBusy(false); }
  }
  function newChat() { setConversationId(""); setMessages([]); setError(""); }
  return <Workspace title="AI workspace"><main style={{ maxWidth: 1280, margin: "0 auto", height: "calc(100vh - 76px)", display: "grid", gridTemplateColumns: "250px 1fr", padding: 20, gap: 18 }}>
    <aside className="card" style={{ padding: 14, overflowY: "auto" }}><button onClick={newChat} className="button" style={{ width: "100%" }}><Plus size={16}/> New conversation</button><div className="muted" style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, margin: "24px 8px 9px" }}>RECENT</div>{conversations.map((conversation) => <button key={conversation._id} onClick={() => void selectConversation(conversation._id)} style={{ width: "100%", textAlign: "left", border: 0, background: conversationId === conversation._id ? "#f0efff" : "transparent", color: "#35415a", padding: "10px 9px", borderRadius: 8, cursor: "pointer", fontSize: 13, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{conversation.title}</button>)}</aside>
    <section className="card" style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
      <div style={{ flex: 1, overflowY: "auto", padding: "30px clamp(18px,5vw,70px)" }}>{messages.length ? messages.map((message, index) => <article key={message.id ?? `${message.role}-${index}`} style={{ display: "flex", gap: 12, marginBottom: 25, alignItems: "flex-start" }}><span className="brand-icon" style={{ flexShrink: 0, width: 30, height: 30, background: message.role === "assistant" ? "#f0efff" : "#edf1f8", color: "#5145e5" }}>{message.role === "assistant" ? <Sparkles size={15}/> : "Y"}</span><div style={{ lineHeight: 1.7, whiteSpace: "pre-wrap", minWidth: 0, flex: 1 }}>{message.content}{message.citations?.map((citation) => <div key={citation.ref} className="card" style={{ padding: 13, marginTop: 11, background: "#fafaff", borderColor: "#e7e4ff", fontSize: 13 }}><div style={{ fontWeight: 700, color: "#5145e5" }}><BookOpen size={14} style={{ display: "inline", marginRight: 6 }}/>{citation.ref} · {citation.document}{citation.pageNumber ? ` · Page ${citation.pageNumber}` : ""}</div><div className="muted" style={{ marginTop: 7, fontStyle: "italic" }}>“{citation.content}”</div></div>)}</div></article>) : <div style={{ minHeight: "100%", display: "grid", placeItems: "center", textAlign: "center" }}><div><span className="brand-icon" style={{ margin: "0 auto", width: 48, height: 48 }}><Sparkles size={22}/></span><h2 style={{ margin: "16px 0 7px" }}>Ask your documents anything</h2><p className="muted">Answers are grounded in your library, with source excerpts.</p><div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 24 }}>{["Summarize my latest upload", "What are the key dates?", "What does this say about leave?"].map((item) => <button className="button secondary" key={item} onClick={() => void send(undefined, item)}>{item}</button>)}</div></div></div>}
      </div>
      {busy && <div className="muted" style={{ padding: "0 30px 15px" }}><LoaderCircle size={16} style={{ display: "inline", animation: "spin 1s linear infinite" }}/> Searching your documents…</div>}
      {error && <div role="alert" style={{ color: "#bd3447", padding: "0 30px 12px", fontSize: 13 }}>{error}</div>}
      <form onSubmit={(event) => void send(event)} style={{ padding: 17, borderTop: "1px solid #edf0f5", display: "flex", gap: 10 }}><input className="field" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask a question about your documents…" maxLength={4000}/><button className="button" disabled={busy || !question.trim()} aria-label="Send question"><Send size={17}/></button></form>
    </section>
  </main></Workspace>;
}
