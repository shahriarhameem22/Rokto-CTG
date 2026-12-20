"use client";
import { useLang } from "./providers";
import { AreaSelect, Check, Field, GroupPicker } from "./ui";

export const emptyDonor = { blood_group: "", area_id: "", date_of_birth: "", last_donation_date: "", emergency_consent: true, listed_publicly: false };
export const donorBody = (d) => ({ ...d, area_id: Number(d.area_id), last_donation_date: d.last_donation_date || null });
export const NEED_GROUP = { en: "Choose your blood group.", bn: "আপনার রক্তের গ্রুপ বেছে নিন।" };

export function DonorFields({ value, set, fields }) {
  const { t } = useLang();
  const put = (key) => (v) => set({ ...value, [key]: v });
  const today = new Date().toISOString().slice(0, 10);
  return <>
    <div className="stack tight"><span className="legend">{t("Your blood group", "আপনার রক্তের গ্রুপ")}</span><GroupPicker value={value.blood_group} onChange={put("blood_group")} label={t("Your blood group", "আপনার রক্তের গ্রুপ")} /></div>
    <Field label={t("Your area", "আপনার এলাকা")} hint={t("We never ask for your home address.", "আমরা কখনও বাসার ঠিকানা চাই না।")} error={fields.area_id}>{(p) => <AreaSelect {...p} value={value.area_id} onChange={put("area_id")} required />}</Field>
    <div className="two">
      <Field label={t("Date of birth", "জন্মতারিখ")} hint={t("Private. Used only to check the age rule.", "গোপন থাকবে। শুধু বয়স যাচাইয়ের জন্য।")} error={fields.date_of_birth}>{(p) => <input {...p} type="date" max={today} required value={value.date_of_birth} onChange={(e) => put("date_of_birth")(e.target.value)} />}</Field>
      <Field label={t("Last donation (if any)", "শেষ রক্তদান (থাকলে)")} error={fields.last_donation_date}>{(p) => <input {...p} type="date" max={today} value={value.last_donation_date} onChange={(e) => put("last_donation_date")(e.target.value)} />}</Field>
    </div>
    <Check checked={value.emergency_consent} onChange={put("emergency_consent")}>{t("Send me emergency alerts when someone nearby needs my blood group.", "কাছাকাছি কারও আমার গ্রুপের রক্ত লাগলে আমাকে জরুরি অ্যালার্ট পাঠান।")}</Check>
    <Check checked={value.listed_publicly} onChange={put("listed_publicly")}>{t("Show me in donor search with my first name, blood group and area only.", "রক্তদাতা তালিকায় শুধু আমার ডাকনাম, রক্তের গ্রুপ ও এলাকা দেখান।")}</Check>
  </>;
}
