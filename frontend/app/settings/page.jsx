"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useAuth, useLang, useLoad, useMember } from "@/components/providers";
import { Action, AreaSelect, Check, ErrorBox, Field, GroupPicker, Loading, PageTitle, useForm } from "@/components/ui";

const bytes = (key) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const b64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function Push() {
  const { t } = useLang();
  const { user, setUser } = useAuth();
  const { data } = useLoad("/me/push/key");
  const [on, setOn] = useState(false);
  const supported = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
  useEffect(() => {
    if (supported) navigator.serviceWorker.getRegistration("/sw.js").then((r) => r?.pushManager.getSubscription()).then((s) => setOn(!!s)).catch(() => {});
  }, [supported]);
  const enable = async () => {
    if ((await Notification.requestPermission()) !== "granted") throw new ApiError(0, { en: "Your browser is blocking notifications. Allow them for this site in the browser settings.", bn: "ব্রাউজার নোটিফিকেশন আটকে রেখেছে। ব্রাউজার সেটিংসে এই সাইটের জন্য অনুমতি দিন।" });
    await navigator.serviceWorker.register("/sw.js");
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(data.key) }).catch(() => { throw new ApiError(0, { en: "This browser couldn't turn on notifications.", bn: "এই ব্রাউজারে নোটিফিকেশন চালু করা যায়নি।" }); });
    await api("/me/push", { method: "POST", body: { endpoint: sub.endpoint, p256dh: b64(sub.getKey("p256dh")), auth: b64(sub.getKey("auth")) } });
    setUser({ ...user, push_alerts: true });
    setOn(true);
  };
  if (!data) return null;
  if (!data.key) return <p className="muted small">{t("Browser alerts aren't set up on this site yet.", "এই সাইটে এখনও ব্রাউজার অ্যালার্ট চালু হয়নি।")}</p>;
  if (!supported) return <p className="muted small">{t("This browser can't show alerts. On iPhone, add the site to your Home Screen first.", "এই ব্রাউজার অ্যালার্ট দেখাতে পারে না। আইফোনে আগে সাইটটি হোম স্ক্রিনে যোগ করুন।")}</p>;
  return on ? <p className="ok">{t("Browser alerts are on for this device.", "এই ডিভাইসে ব্রাউজার অ্যালার্ট চালু আছে।")}</p> : <div><Action className="btn" onAct={enable}>{t("Turn on alerts on this device", "এই ডিভাইসে অ্যালার্ট চালু করুন")}</Action></div>;
}

function Settings({ user }) {
  const { t } = useLang();
  const { setUser } = useAuth();
  const router = useRouter();
  const { data: donor, setData } = useLoad(user.is_donor ? "/me/donor" : null);
  const [saved, setSaved] = useState("");
  const [toggleError, setToggleError] = useState(null);
  const profile = useForm(async (e) => {
    setSaved("");
    setUser(await api("/me", { method: "PATCH", body: Object.fromEntries(new FormData(e.target)) }));
    setSaved("profile");
  });
  const password = useForm(async (e) => {
    setSaved("");
    const form = e.target;
    await api("/auth/password", { method: "POST", body: Object.fromEntries(new FormData(form)) });
    form.reset();
    setSaved("password");
  });
  const remove = useForm(async (e) => {
    if (!window.confirm(t("Delete your account and personal data? This can't be undone.", "আপনার অ্যাকাউন্ট ও ব্যক্তিগত তথ্য মুছবেন? এটি ফেরানো যাবে না।"))) return;
    await api("/me/delete", { method: "POST", body: Object.fromEntries(new FormData(e.target)) });
    setUser(null);
    router.push("/");
  });
  const guard = (fn) => (v) => { setToggleError(null); fn(v).catch(setToggleError); };
  const mine = (key) => guard(async (v) => setUser(await api("/me", { method: "PATCH", body: { [key]: v } })));
  const don = (key) => guard(async (v) => setData(await api("/me/donor", { method: "PATCH", body: { [key]: v } })));
  const resets = t("Changing this means you'll need to verify your profile again. Continue?", "এটি বদলালে প্রোফাইল আবার যাচাই করতে হবে। চালিয়ে যাবেন?");
  const verified = ["verified", "pending"].includes(donor?.verification_status);
  return <div className="wrap narrow section stack">
    <section className="panel stack"><h2>{t("Alerts", "অ্যালার্ট")}</h2>
      {donor && <><Check checked={donor.emergency_consent} onChange={don("emergency_consent")}>{t("Emergency alerts for my blood group", "আমার গ্রুপের রক্তের জরুরি অ্যালার্ট")}</Check><Check checked={donor.reminder_consent} onChange={don("reminder_consent")}>{t("Remind me when I may be ready to donate again", "আবার রক্তদানের সময় হলে মনে করিয়ে দিন")}</Check><Check checked={donor.listed_publicly} onChange={don("listed_publicly")}>{t("Show my first name, group and area in donor search", "রক্তদাতা তালিকায় আমার ডাকনাম, গ্রুপ ও এলাকা দেখান")}</Check></>}
      <Check checked={user.email_alerts} onChange={mine("email_alerts")}>{t("Send alerts by email", "ইমেইলে অ্যালার্ট পাঠান")}</Check>
      <Check checked={user.push_alerts} onChange={mine("push_alerts")}>{t("Send alerts to my browser", "ব্রাউজারে অ্যালার্ট পাঠান")}</Check>
      <Check checked={user.campaign_news} onChange={mine("campaign_news")}>{t("Tell me about donation camps", "রক্তদান ক্যাম্পের খবর জানান")}</Check>
      <ErrorBox error={toggleError} /><Push /></section>
    <form className="panel stack" onSubmit={profile.onSubmit}><h2>{t("Profile", "প্রোফাইল")}</h2>
      <Field label={t("Full name", "পূর্ণ নাম")} hint={verified ? t("If you change your name, you'll need to verify again.", "নাম বদলালে আবার যাচাই করতে হবে।") : null} error={profile.fields.name}>{(p) => <input {...p} name="name" defaultValue={user.name} required minLength={2} maxLength={100} />}</Field>
      <Field label={t("Mobile number", "মোবাইল নম্বর")} error={profile.fields.phone && t("Enter a Bangladeshi mobile number, such as 01712345678.", "বাংলাদেশি মোবাইল নম্বর দিন, যেমন 01712345678।")}>{(p) => <input {...p} name="phone" type="tel" defaultValue={user.phone || ""} required />}</Field>
      <ErrorBox error={profile.error} />{saved === "profile" && <p className="ok" role="status">{t("Saved", "সংরক্ষিত হয়েছে")}</p>}<div><button className="btn" disabled={profile.busy}>{t("Save profile", "প্রোফাইল সংরক্ষণ করুন")}</button></div></form>
    {donor && <section className="panel stack"><h2>{t("Donor details", "রক্তদাতার তথ্য")}</h2>
      <Field label={t("Area", "এলাকা")}>{(p) => <AreaSelect {...p} value={donor.area.id} onChange={(v) => v && don("area_id")(Number(v))} />}</Field>
      <div className="stack tight"><span className="legend">{t("Blood group", "রক্তের গ্রুপ")}</span><GroupPicker value={donor.blood_group} label={t("Blood group", "রক্তের গ্রুপ")} onChange={(g) => g !== donor.blood_group && (!verified || window.confirm(resets)) && don("blood_group")(g)} /></div></section>}
    <form className="panel stack" onSubmit={password.onSubmit}><h2>{t("Password", "পাসওয়ার্ড")}</h2>
      <Field label={t("Current password", "বর্তমান পাসওয়ার্ড")}>{(p) => <input {...p} name="current" type="password" autoComplete="current-password" required />}</Field>
      <Field label={t("New password", "নতুন পাসওয়ার্ড")} hint={t("At least 8 characters.", "কমপক্ষে ৮টি অক্ষর।")}>{(p) => <input {...p} name="new" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />}</Field>
      <ErrorBox error={password.error} />{saved === "password" && <p className="ok" role="status">{t("Password changed", "পাসওয়ার্ড বদলানো হয়েছে")}</p>}<div><button className="btn" disabled={password.busy}>{t("Change password", "পাসওয়ার্ড বদলান")}</button></div></form>
    {user.role !== "admin" && <form className="panel stack" onSubmit={remove.onSubmit}><h2>{t("Delete account", "অ্যাকাউন্ট মুছুন")}</h2><p>{t("This removes your profile, documents, donation history and contact details.", "এতে আপনার প্রোফাইল, কাগজপত্র, রক্তদানের ইতিহাস ও যোগাযোগের তথ্য মুছে যাবে।")}</p>
      <Field label={t("Your password", "আপনার পাসওয়ার্ড")}>{(p) => <input {...p} name="password" type="password" autoComplete="current-password" required />}</Field><ErrorBox error={remove.error} /><div><button className="btn plain" disabled={remove.busy}>{t("Delete my account", "আমার অ্যাকাউন্ট মুছুন")}</button></div></form>}
  </div>;
}
export default function Page() {
  const { t } = useLang();
  const user = useMember();
  return <><PageTitle title={t("Settings", "সেটিংস")} />{user ? <Settings user={user} /> : <div className="wrap section"><Loading /></div>}</>;
}
