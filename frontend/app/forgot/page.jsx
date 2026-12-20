"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useLang } from "@/components/providers";
import { ErrorBox, Field, PageTitle, useForm } from "@/components/ui";

export default function Forgot() {
  const { t } = useLang();
  const [done, setDone] = useState(null);
  const form = useForm(async (e) => setDone(await api("/auth/forgot", { method: "POST", body: Object.fromEntries(new FormData(e.target)) })));
  return <><PageTitle title={t("Forgot your password?", "পাসওয়ার্ড ভুলে গেছেন?")} />
    <div className="wrap narrow section"><form className="panel stack" onSubmit={form.onSubmit}>
      {done ? (done.email_enabled
        ? <p className="ok">{t("If that email has an account, a link is on its way. It works for 30 minutes.", "এই ইমেইলে অ্যাকাউন্ট থাকলে একটি লিংক পাঠানো হয়েছে। এটি ৩০ মিনিট কাজ করবে।")}</p>
        : <p className="note">{t("Email isn't set up on this site yet. Please ", "এই সাইটে এখনও ইমেইল চালু হয়নি। অনুগ্রহ করে ")}<Link href="/contact">{t("contact us", "আমাদের সাথে যোগাযোগ করুন")}</Link>{t(" for help.", "।")}</p>) : <>
        <Field label={t("Your account email", "আপনার অ্যাকাউন্টের ইমেইল")} error={form.fields.email}>{(p) => <input {...p} name="email" type="email" autoComplete="email" required />}</Field>
        <ErrorBox error={form.error} /><button className="btn" disabled={form.busy}>{t("Email me a link", "লিংক পাঠান")}</button></>}
    </form></div></>;
}
