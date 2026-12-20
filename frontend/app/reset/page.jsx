"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth, useLang } from "@/components/providers";
import { ErrorBox, Field, PageTitle, useForm } from "@/components/ui";

function Reset() {
  const { t } = useLang();
  const { setUser } = useAuth();
  const router = useRouter();
  const token = useSearchParams().get("token") || "";
  const form = useForm(async (e) => {
    setUser(await api("/auth/reset", { method: "POST", body: { token, password: new FormData(e.target).get("password") } }));
    router.replace("/dashboard");
  });
  return <><PageTitle title={t("Choose a new password", "নতুন পাসওয়ার্ড দিন")} />
    <div className="wrap narrow section"><form className="panel stack" onSubmit={form.onSubmit}>
      <Field label={t("New password", "নতুন পাসওয়ার্ড")} hint={t("At least 8 characters.", "কমপক্ষে ৮টি অক্ষর।")}>{(p) => <input {...p} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />}</Field>
      <ErrorBox error={form.error} /><button className="btn" disabled={form.busy}>{t("Change password", "পাসওয়ার্ড বদলান")}</button>
    </form></div></>;
}
export default function Page() { return <Suspense><Reset /></Suspense>; }
