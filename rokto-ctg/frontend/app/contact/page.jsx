"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth, useLang } from "@/components/providers";
import { ErrorBox, Field, PageTitle, useForm } from "@/components/ui";

export default function Contact() {
  const { t } = useLang();
  const { user } = useAuth();
  const [done, setDone] = useState(false);
  const form = useForm(async (e) => { await api("/contact", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }); setDone(true); });
  return <><PageTitle title={t("Contact us", "যোগাযোগ করুন")} text={t("Questions, problems or partnership ideas are all welcome. This form is not for emergencies.", "প্রশ্ন, সমস্যা বা একসাথে কাজের প্রস্তাব, সবই জানাতে পারেন। এই ফর্ম জরুরি অবস্থার জন্য নয়।")} /><div className="wrap narrow section">
    {done ? <p className="ok">{t("Message sent. We'll reply by email.", "বার্তা পাঠানো হয়েছে। আমরা ইমেইলে উত্তর দেব।")}</p> : <form className="panel stack" onSubmit={form.onSubmit}>
      <Field label={t("Your email", "আপনার ইমেইল")} error={form.fields.email}>{(p) => <input {...p} key={user?.email} name="email" type="email" defaultValue={user?.email} autoComplete="email" required />}</Field>
      <Field label={t("Message", "বার্তা")} error={form.fields.message}>{(p) => <textarea {...p} name="message" required minLength={5} maxLength={1000} />}</Field>
      <ErrorBox error={form.error} /><button className="btn" disabled={form.busy}>{t("Send message", "বার্তা পাঠান")}</button></form>}
  </div></>;
}
