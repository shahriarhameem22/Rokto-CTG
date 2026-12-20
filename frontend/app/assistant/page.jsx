"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send } from "lucide-react";
import { api } from "@/lib/api";
import { useLang } from "@/components/providers";
import { ErrorBox, PageTitle } from "@/components/ui";

export default function Assistant() {
  const { t, lang } = useLang();
  const [chat, setChat] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const end = useRef(null);
  useEffect(() => { if (chat.length) end.current?.scrollIntoView({ block: "nearest" }); }, [chat]);
  const ask = async (message) => {
    if (!message.trim() || busy) return;
    setChat((c) => [...c, { me: true, text: message }]);
    setDraft(""); setBusy(true); setError(null);
    try {
      const r = await api("/assistant", { method: "POST", body: { message, language: lang } });
      setChat((c) => [...c, { text: r.reply, link: r.link }]);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const ideas = [t("How do I request blood?", "কীভাবে রক্তের অনুরোধ করব?"), t("How do I prepare to donate?", "রক্তদানের প্রস্তুতি কী?"), t("What should I do after donating?", "রক্ত দেওয়ার পরে কী করব?"), t("Is my phone number private?", "আমার ফোন নম্বর কি গোপন থাকে?")];
  return <><PageTitle title={t("Ask the assistant", "সহকারীকে জিজ্ঞেস করুন")} text={t("Simple answers about blood donation and using Rokto CTG.", "রক্তদান ও রক্ত CTG ব্যবহার নিয়ে সহজ উত্তর।")} /><div className="wrap narrow section stack">
    <p className="note">{t("I'm not a doctor. I can't confirm whether you can donate, and I don't replace medical screening.", "আমি চিকিৎসক নই। আপনি রক্ত দিতে পারবেন কি না তা নিশ্চিত করতে পারি না এবং আমি চিকিৎসা স্ক্রিনিংয়ের বিকল্প নই।")}</p>
    <div className="chat" role="log" aria-live="polite">{chat.map((m, i) => <div key={i} className={`bubble ${m.me ? "me" : ""}`}>{m.text}{m.link && <><br /><Link href={m.link}>{t("Open this page", "পেজটি খুলুন")}</Link></>}</div>)}{busy && <div className="bubble muted">{t("Thinking…", "ভাবছি…")}</div>}<div ref={end} /></div>
    {!chat.length && <div className="choice">{ideas.map((q) => <button key={q} onClick={() => ask(q)}>{q}</button>)}</div>}
    <ErrorBox error={error} />
    <form className="ask" onSubmit={(e) => { e.preventDefault(); ask(draft); }}><input aria-label={t("Your question", "আপনার প্রশ্ন")} placeholder={t("Type your question", "আপনার প্রশ্ন লিখুন")} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} /><button className="btn red" disabled={busy || !draft.trim()}><Send size={20} aria-hidden="true" />{t("Ask", "জিজ্ঞেস করুন")}</button></form>
  </div></>;
}
