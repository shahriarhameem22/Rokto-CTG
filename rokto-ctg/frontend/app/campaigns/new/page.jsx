"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useLang, useMember } from "@/components/providers";
import { AreaSelect, ErrorBox, Field, Loading, PageTitle, useForm } from "@/components/ui";

export default function NewCampaign() {
  const { t } = useLang();
  const user = useMember(["organizer", "admin"]);
  const router = useRouter();
  const [area, setArea] = useState("");
  const form = useForm(async (e) => {
    const v = Object.fromEntries(new FormData(e.target));
    const c = await api("/campaigns", { method: "POST", body: { ...v, area_id: Number(area), capacity: Number(v.capacity), starts_at: `${v.starts_at}:00+06:00`, ends_at: `${v.ends_at}:00+06:00` } });
    router.push(`/campaigns/${c.id}`);
  });
  const f = form.fields;
  return <><PageTitle title={t("Add a donation camp", "রক্তদান ক্যাম্প যোগ করুন")} text={t("An admin approves each camp before it's public.", "প্রকাশের আগে অ্যাডমিন প্রতিটি ক্যাম্প অনুমোদন করেন।")} /><div className="wrap narrow section">{!user ? <Loading /> : <form className="panel stack" onSubmit={form.onSubmit}>
    <Field label={t("Name of the camp", "ক্যাম্পের নাম")} error={f.title}>{(p) => <input {...p} name="title" required minLength={4} maxLength={160} />}</Field>
    <Field label={t("About the camp", "ক্যাম্প সম্পর্কে")} error={f.description}>{(p) => <textarea {...p} name="description" required minLength={10} maxLength={2000} />}</Field>
    <div className="two"><Field label={t("Venue", "স্থান")} error={f.venue}>{(p) => <input {...p} name="venue" required minLength={3} maxLength={200} />}</Field><Field label={t("Area", "এলাকা")}>{(p) => <AreaSelect {...p} value={area} onChange={setArea} required />}</Field></div>
    <div className="two"><Field label={t("Starts", "শুরু")}>{(p) => <input {...p} name="starts_at" type="datetime-local" required />}</Field><Field label={t("Ends", "শেষ")}>{(p) => <input {...p} name="ends_at" type="datetime-local" required />}</Field></div>
    <Field label={t("Places", "আসন")} error={f.capacity}>{(p) => <input {...p} name="capacity" type="number" min={1} max={5000} defaultValue={100} required />}</Field>
    <ErrorBox error={form.error} /><button className="btn red" disabled={form.busy}>{t("Send for approval", "অনুমোদনের জন্য পাঠান")}</button></form>}</div></>;
}
