"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useLang, useMember } from "@/components/providers";
import { AreaSelect, ErrorBox, Field, GroupPicker, Loading, PageTitle, useForm } from "@/components/ui";
import { ArtAlert } from "@/components/art";
import { GROUPS } from "@/lib/labels";

const dhakaNow = (hours) => new Date(Date.now() + (6 + hours) * 3600e3).toISOString().slice(0, 16);

function NewRequest() {
  const { t, num } = useLang();
  const user = useMember();
  const router = useRouter();
  const params = useSearchParams();
  const [group, setGroup] = useState(GROUPS.includes(params.get("group")) ? params.get("group") : "");
  const [area, setArea] = useState(params.get("area") || "");
  const [urgency, setUrgency] = useState("urgent");
  const form = useForm(async (e) => {
    if (!group) throw new ApiError(0, { en: "Choose the blood group needed.", bn: "প্রয়োজনীয় রক্তের গ্রুপ বেছে নিন।" });
    const v = Object.fromEntries(new FormData(e.target));
    const r = await api("/requests", { method: "POST", body: { ...v, blood_group: group, urgency, area_id: Number(area), quantity: Number(v.quantity), required_at: `${v.required_at}:00+06:00` } });
    router.push(`/requests/${r.id}`);
  });
  const f = form.fields;
  if (!user) return <div className="wrap section"><Loading /></div>;
  return <><PageTitle title={t("Request blood", "রক্তের অনুরোধ করুন")} text={t("We check each request, then alert suitable donors nearby. In an emergency, call the hospital's blood bank too.", "আমরা প্রতিটি অনুরোধ যাচাই করে কাছের উপযুক্ত রক্তদাতাদের জানাই। জরুরি হলে হাসপাতালের ব্লাড ব্যাংকেও ফোন করুন।")} />
    <div className="wrap section dash"><form className="panel stack" onSubmit={form.onSubmit}>
      <div className="stack tight"><span className="legend">{t("Blood group needed", "প্রয়োজনীয় রক্তের গ্রুপ")}</span><GroupPicker value={group} onChange={setGroup} label={t("Blood group needed", "প্রয়োজনীয় রক্তের গ্রুপ")} /></div>
      <div className="stack tight"><span className="legend">{t("How urgent is it?", "কতটা জরুরি?")}</span><div className="choice" role="group"><button type="button" aria-pressed={urgency === "urgent"} onClick={() => setUrgency("urgent")}>{t("Urgent", "জরুরি")}</button><button type="button" aria-pressed={urgency === "normal"} onClick={() => setUrgency("normal")}>{t("Planned", "পরিকল্পিত")}</button></div></div>
      <div className="two">
        <Field label={t("Bags needed", "কত ব্যাগ")} error={f.quantity}>{(p) => <select {...p} name="quantity">{[...Array(10)].map((_, i) => <option key={i} value={i + 1}>{num(i + 1)}</option>)}</select>}</Field>
        <Field label={t("Needed by", "কখন লাগবে")} hint={t("Bangladesh time", "বাংলাদেশ সময়")} error={f.required_at}>{(p) => <input {...p} name="required_at" type="datetime-local" min={dhakaNow(0)} max={dhakaNow(29 * 24)} defaultValue={dhakaNow(6)} required />}</Field>
      </div>
      <div className="two">
        <Field label={t("Hospital", "হাসপাতাল")} error={f.hospital}>{(p) => <input {...p} name="hospital" required minLength={3} maxLength={160} />}</Field>
        <Field label={t("Hospital area", "হাসপাতালের এলাকা")} error={f.area_id}>{(p) => <AreaSelect {...p} value={area} onChange={setArea} required />}</Field>
      </div>
      <div className="two">
        <Field label={t("Contact person", "যোগাযোগের ব্যক্তি")} error={f.contact_name}>{(p) => <input {...p} name="contact_name" defaultValue={user.name} required minLength={2} maxLength={100} />}</Field>
        <Field label={t("Contact number", "যোগাযোগের নম্বর")} error={f.contact_phone && t("Enter a Bangladeshi mobile number, such as 01712345678.", "বাংলাদেশি মোবাইল নম্বর দিন, যেমন 01712345678।")}>{(p) => <input {...p} name="contact_phone" type="tel" defaultValue={user.phone || ""} required />}</Field>
      </div>
      <Field label={t("Short note (optional)", "সংক্ষিপ্ত নোট (ঐচ্ছিক)")} hint={t("Don't include the patient's name or medical records.", "রোগীর নাম বা চিকিৎসার কাগজের তথ্য লিখবেন না।")} error={f.details}>{(p) => <textarea {...p} name="details" maxLength={500} />}</Field>
      <ErrorBox error={form.error} />
      <button className="btn red big" disabled={form.busy}>{t("Send request", "অনুরোধ পাঠান")}</button>
    </form>
    <aside className="stack"><ArtAlert /><h3>{t("Who sees this?", "কে এটি দেখতে পাবেন?")}</h3><p>{t("Everyone sees the blood group, area and time. Logged-in members also see the hospital. Only donors who agree to help see the contact name, number and note.", "সবাই রক্তের গ্রুপ, এলাকা ও সময় দেখেন। লগ ইন করা সদস্যরা হাসপাতালও দেখেন। শুধু যেসব রক্তদাতা রাজি হন, তাঁরাই নাম, নম্বর ও নোট দেখেন।")}</p></aside></div></>;
}
export default function Page() { return <Suspense><NewRequest /></Suspense>; }
