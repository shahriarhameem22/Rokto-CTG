"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useLang, useLoad, useMember } from "@/components/providers";
import { Badge, Check, Empty, ErrorBox, Field, Loading, PageTitle, useForm } from "@/components/ui";
import { ArtPrivacy } from "@/components/art";
import { VERIFY_STATUS } from "@/lib/labels";

export default function Verify() {
  const { t } = useLang();
  const user = useMember();
  const [consent, setConsent] = useState(false);
  const { data: d, error, setData } = useLoad(user?.is_donor ? "/me/donor" : null);
  const form = useForm(async (e) => {
    const body = new FormData(e.target);
    body.set("consent", String(consent));
    setData(await api("/me/verification", { method: "POST", body }));
    window.scrollTo(0, 0);
  });
  const accept = "image/jpeg,image/png,application/pdf";
  return <><PageTitle title={t("Verify your donor profile", "রক্তদাতা প্রোফাইল যাচাই")} text={t("Patients trust verified donors. A reviewer checks two documents.", "রোগীরা যাচাইকৃত রক্তদাতার উপর ভরসা করেন। একজন যাচাইকারী দুটি কাগজ নিজে দেখেন।")} />
    <div className="wrap section">{!user ? <Loading /> : !user.is_donor ? <Empty title={t("Create a donor profile first", "আগে রক্তদাতা প্রোফাইল তৈরি করুন")}><Link className="btn" href="/dashboard">{t("Go to dashboard", "ড্যাশবোর্ডে যান")}</Link></Empty> : !d ? <Loading error={error} />
      : ["pending", "verified"].includes(d.verification_status) ? <div className="panel stack"><div><Badge of={VERIFY_STATUS} value={d.verification_status} /></div><h2>{d.verification_status === "verified" ? t("You're a verified donor", "আপনি যাচাইকৃত রক্তদাতা") : t("Thank you, we have your documents", "ধন্যবাদ, আপনার কাগজপত্র পেয়েছি")}</h2>{d.verification_status === "pending" && <p>{t("We'll notify you when the review is done.", "যাচাই শেষ হলে আপনাকে জানাব।")}</p>}<div><Link className="btn" href="/dashboard">{t("Go to dashboard", "ড্যাশবোর্ডে যান")}</Link></div></div>
      : <div className="dash"><form className="panel stack" onSubmit={form.onSubmit}>
        {d.review_note && <p className="note"><strong>{t("Reviewer's note:", "যাচাইকারীর নোট:")}</strong> {d.review_note}</p>}
        <Field label={t("Identity document", "পরিচয়পত্র")} hint={t("NID, passport or student card. JPG, PNG or PDF, up to 5 MB.", "এনআইডি, পাসপোর্ট বা স্টুডেন্ট কার্ড। JPG, PNG বা PDF, সর্বোচ্চ ৫ মেগাবাইট।")}>{(p) => <input {...p} type="file" name="identity" accept={accept} required />}</Field>
        <Field label={t("Proof of blood group", "রক্তের গ্রুপের প্রমাণ")} hint={t("A lab report or donor card.", "ল্যাব রিপোর্ট বা ডোনার কার্ড।")}>{(p) => <input {...p} type="file" name="blood_group" accept={accept} required />}</Field>
        <Check checked={consent} onChange={setConsent} required>{t("I agree that authorised Rokto CTG reviewers may view these documents only to verify my donor profile.", "শুধু আমার রক্তদাতা প্রোফাইল যাচাইয়ের জন্য রক্ত CTG-এর অনুমোদিত যাচাইকারীরা এই কাগজগুলো দেখতে পারবেন, এতে আমি সম্মত।")}</Check>
        <ErrorBox error={form.error} /><button className="btn red" disabled={form.busy}>{form.busy ? t("Uploading…", "আপলোড হচ্ছে…") : t("Send for review", "যাচাইয়ের জন্য পাঠান")}</button>
      </form><aside className="stack"><ArtPrivacy /><h3>{t("How we protect them", "আমরা যেভাবে সুরক্ষিত রাখি")}</h3><p>{t("Files are encrypted. Only reviewers can open them, and every view is recorded. We delete them after the review period ends.", "ফাইল এনক্রিপ্ট করা থাকে। শুধু যাচাইকারীরা খুলতে পারেন এবং প্রতিবার দেখার রেকর্ড থাকে। যাচাইয়ের মেয়াদ শেষে আমরা মুছে ফেলি।")}</p></aside></div>}</div></>;
}
