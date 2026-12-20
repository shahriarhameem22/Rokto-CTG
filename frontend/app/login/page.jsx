"use client";
import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth, useLang } from "@/components/providers";
import { ErrorBox, Field, PageTitle, useForm } from "@/components/ui";

const safeNext = (v) => (v && /^\/(?![\/\\])/.test(v) ? v : "/dashboard");

function Login() {
  const { t } = useLang();
  const { user, setUser } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  useEffect(() => { if (user) router.replace(next); }, [user, next, router]);
  const form = useForm(async (e) => {
    const body = Object.fromEntries(new FormData(e.target));
    setUser(await api("/auth/login", { method: "POST", body }));
  });
  return <><PageTitle title={t("Log in", "লগ ইন")} />
    <div className="wrap narrow section"><form className="panel stack" onSubmit={form.onSubmit}>
      <Field label={t("Email", "ইমেইল")} error={form.fields.email}>{(p) => <input {...p} name="email" type="email" autoComplete="email" required />}</Field>
      <Field label={t("Password", "পাসওয়ার্ড")}>{(p) => <input {...p} name="password" type="password" autoComplete="current-password" required />}</Field>
      <ErrorBox error={form.error} />
      <button className="btn wide" disabled={form.busy}>{t("Log in", "লগ ইন")}</button>
      <div className="row spread"><Link href="/forgot">{t("Forgot your password?", "পাসওয়ার্ড ভুলে গেছেন?")}</Link><Link href={`/register?next=${encodeURIComponent(next)}`}>{t("Create an account", "অ্যাকাউন্ট তৈরি করুন")}</Link></div>
    </form></div></>;
}
export default function Page() { return <Suspense><Login /></Suspense>; }
