import Link from "next/link";
import { ArrowRight, BookOpen, Check, FileSearch, LockKeyhole, Sparkles } from "lucide-react";

export default function Home() {
  return <main style={{ background: "white", minHeight: "100vh" }}>
    <header style={{ height: 78, maxWidth: 1160, margin: "auto", padding: "0 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <a className="brand" href="/"><span className="brand-icon"><Sparkles size={18}/></span><span>DocuMind<span style={{ color: "#6558e9" }}> AI</span></span></a>
      <nav style={{ display: "flex", gap: 24, alignItems: "center", fontSize: 14 }}><a href="#features">Features</a><a href="#privacy">Privacy</a><Link href="/login">Sign in</Link><Link href="/register" className="button">Get started <ArrowRight size={16}/></Link></nav>
    </header>
    <section style={{ maxWidth: 1160, margin: "auto", padding: "96px 24px 110px", textAlign: "center" }}>
      <div style={{ display: "inline-flex", padding: "8px 13px", borderRadius: 30, color: "#5145e5", background: "#f0efff", fontSize: 13, fontWeight: 700 }}><Sparkles size={15} style={{ marginRight: 7 }}/> KNOW WHAT YOUR DOCUMENTS KNOW</div>
      <h1 style={{ fontSize: "clamp(46px,7vw,76px)", lineHeight: 1.04, letterSpacing: "-4px", maxWidth: 850, margin: "25px auto 22px" }}>Your documents.<br/><span style={{ color: "#5b50e7" }}>Your knowledge.</span></h1>
      <p className="muted" style={{ fontSize: 19, maxWidth: 650, margin: "0 auto 32px", lineHeight: 1.7 }}>One conversation. Ask questions across your files and get clear answers grounded in sources you can verify.</p>
      <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}><Link href="/register" className="button" style={{ padding: "14px 20px" }}>Start your workspace <ArrowRight size={17}/></Link><Link href="/login" className="button secondary" style={{ padding: "14px 20px" }}>I already have an account</Link></div>
      <div className="card" style={{ maxWidth: 820, padding: 26, margin: "76px auto 0", textAlign: "left", background: "linear-gradient(135deg,#fff,#f8f7ff)" }}>
        <div style={{ color: "#766bea", fontSize: 13, fontWeight: 700 }}>YOUR PRIVATE DOCUMENT WORKSPACE</div><p style={{ fontSize: 22, margin: "12px 0 20px", fontWeight: 650 }}>Ask a question about a document you have uploaded.</p>
        <div style={{ background: "white", border: "1px solid #e8ebf2", borderRadius: 12, padding: 18, color: "#718096" }}>When evidence is found, the response will include verified source references and supporting excerpts from your documents.</div>
      </div>
    </section>
    <section id="features" style={{ background: "#f7f8fc", padding: "78px 24px" }}><div style={{ maxWidth: 1080, margin: "auto" }}><h2 style={{ fontSize: 36, textAlign: "center", letterSpacing: -1 }}>Built for answers you can trust</h2><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 18, marginTop: 34 }}>{[
      { Icon: FileSearch, title: "Search by meaning", text: "Find relevant passages across PDFs, Word documents, and plain text—not just matching keywords." },
      { Icon: BookOpen, title: "Evidence in every answer", text: "Trace answers back to the original document, page, and supporting excerpt." },
      { Icon: LockKeyhole, title: "Private by design", text: "Your files and conversations belong to your account and stay isolated from other users." },
    ].map(({ Icon, title, text }) => <article className="card" key={title} style={{ padding: 24 }}><div className="brand-icon"><Icon size={18}/></div><h3>{title}</h3><p className="muted" style={{ lineHeight: 1.65 }}>{text}</p></article>)}</div></div></section>
    <section id="privacy" style={{ maxWidth: 900, margin: "auto", padding: "76px 24px", textAlign: "center" }}><h2 style={{ fontSize: 34 }}>Clarity, without the guesswork.</h2><p className="muted" style={{ lineHeight: 1.7 }}>DocuMind searches only your current, processed documents. When the evidence is not there, it says so—rather than making up an answer.</p><div style={{ display: "flex", justifyContent: "center", gap: 20, marginTop: 24, flexWrap: "wrap" }}><span><Check size={16} style={{ display: "inline", color: "#5145e5" }}/> Grounded citations</span><span><Check size={16} style={{ display: "inline", color: "#5145e5" }}/> Private document storage</span><span><Check size={16} style={{ display: "inline", color: "#5145e5" }}/> Version-aware search</span></div></section>
    <footer style={{ padding: 28, textAlign: "center", borderTop: "1px solid #e8ebf2", color: "#718096", fontSize: 13 }}>© 2026 DocuMind AI · Your documents. Your knowledge. One conversation.</footer>
  </main>;
}
