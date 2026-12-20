"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useAuth, useLang } from "@/components/providers";
import { Check, ErrorBox, Field, PageTitle, useForm } from "@/components/ui";
import { DonorFields, donorBody, emptyDonor, NEED_GROUP } from "@/components/donor-fields";

function Register() {
  const { t, lang } = useLang();
  const { setUser } = useAuth();
  const router = useRouter();
  const raw = useSearchParams().get("next");
  const next = raw && /^\/(?![\/\\])/.test(raw) ? raw : null;
  const [isDonor, setIsDonor] = useState(!next?.startsWith("/requests"));
  const [donor, setDonor] = useState(emptyDonor);
  const [terms, setTerms] = useState(false);
  const form = useForm(async (e) => {
    if (isDonor && !donor.blood_group) throw new ApiError(0, NEED_GROUP);
    const { name, email, phone, password } = Object.fromEntries(new FormData(e.target));
    const user = await api("/auth/register", { method: "POST", body: { name, email, phone, password, accept_terms: terms, language: lang, donor: isDonor ? donorBody(donor) : null } });
    setUser(user);
    router.push(next || (isDonor ? "/verify" : "/requests/new"));
  });
  const f = form.fields;
  return <><PageTitle title={isDonor ? t("Become a donor", "রক্তদাতা হোন") : t("Create an account", "অ্যাকাউন্ট তৈরি করুন")} text={t("It takes about two minutes.", "প্রায় দুই মিনিট লাগবে।")} />
    <div className="wrap narrow section"><form className="panel stack" onSubmit={form.onSubmit}>
      <div className="choice" role="group" aria-label={t("Account type", "অ্যাকাউন্টের ধরন")}>
        <button type="button" aria-pressed={isDonor} onClick={() => setIsDonor(true)}>{t("I want to donate", "রক্ত দিতে চাই")}</button>
        <button type="button" aria-pressed={!isDonor} onClick={() => setIsDonor(false)}>{t("I need blood for someone", "কারও জন্য রক্ত প্রয়োজন")}</button>
      </div>
      <Field label={t("Full name", "পূর্ণ নাম")} hint={isDonor ? t("Use the name on your identity document.", "পরিচয়পত্রের নাম লিখুন।") : null} error={f.name}>{(p) => <input {...p} name="name" autoComplete="name" required minLength={2} maxLength={100} />}</Field>
      <div className="two">
        <Field label={t("Email", "ইমেইল")} error={f.email}>{(p) => <input {...p} name="email" type="email" autoComplete="email" required />}</Field>
        <Field label={t("Mobile number", "মোবাইল নম্বর")} error={f.phone && t("Enter a Bangladeshi mobile number, such as 01712345678.", "বাংলাদেশি মোবাইল নম্বর দিন, যেমন 01712345678।")}>{(p) => <input {...p} name="phone" type="tel" autoComplete="tel" placeholder="01712345678" required />}</Field>
      </div>
      <Field label={t("Password", "পাসওয়ার্ড")} hint={t("At least 8 characters.", "কমপক্ষে ৮টি অক্ষর।")} error={f.password}>{(p) => <input {...p} name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />}</Field>
      {isDonor && <DonorFields value={donor} set={setDonor} fields={f} />}
      <Check checked={terms} onChange={setTerms} required>{t("I accept the ", "আমি ")}<Link href="/terms" target="_blank">{t("terms", "শর্তাবলি")}</Link>{t(" and ", " ও ")}<Link href="/privacy" target="_blank">{t("privacy notice", "গোপনীয়তা নীতি")}</Link>{t(".", " মেনে নিচ্ছি।")}</Check>
      <ErrorBox error={form.error} />
      <button className="btn red wide" disabled={form.busy}>{t("Create account", "অ্যাকাউন্ট তৈরি করুন")}</button>
      <p>{t("Already have an account?", "আগে থেকেই অ্যাকাউন্ট আছে?")} <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}>{t("Log in", "লগ ইন করুন")}</Link></p>
    </form></div></>;
}
export default function Page() { return <Suspense><Register /></Suspense>; }
