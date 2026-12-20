"use client";
import { useState } from "react";
import Link from "next/link";
import { Award, History, Settings, ShieldCheck, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth, useLang, useLoad, useMember } from "@/components/providers";
import { Action, Badge, Empty, ErrorBox, Field, Loading, PageTitle, useForm } from "@/components/ui";
import { DonorFields, donorBody, emptyDonor, NEED_GROUP } from "@/components/donor-fields";
import MyRequests from "@/components/my-requests";
import { AVAILABILITY, BADGES, DONATION_TYPE, REQUEST_STATUS, showGroup, VERIFY_STATUS } from "@/lib/labels";

function JoinDonor() {
  const { t } = useLang();
  const { user, setUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [donor, setDonor] = useState(emptyDonor);
  const form = useForm(async () => {
    if (!donor.blood_group) throw new ApiError(0, NEED_GROUP);
    await api("/me/donor", { method: "POST", body: donorBody(donor) });
    setUser({ ...user, is_donor: true });
  });
  return <section className="panel stack"><h2>{t("Become a donor too", "আপনিও রক্তদাতা হোন")}</h2><p>{t("Add your blood group and area to get alerts when someone nearby needs you.", "কাছের কারও প্রয়োজনে অ্যালার্ট পেতে রক্তের গ্রুপ ও এলাকা যোগ করুন।")}</p>
    {open ? <form className="stack" onSubmit={form.onSubmit}><DonorFields value={donor} set={setDonor} fields={form.fields} /><ErrorBox error={form.error} /><button className="btn red" disabled={form.busy}>{t("Create donor profile", "রক্তদাতা প্রোফাইল তৈরি করুন")}</button></form> : <div><button className="btn red" onClick={() => setOpen(true)}>{t("Add donor details", "রক্তদাতার তথ্য দিন")}</button></div>}</section>;
}

function AddDonation({ onDone }) {
  const { t, pair } = useLang();
  const [open, setOpen] = useState(false);
  const form = useForm(async (e) => {
    onDone(await api("/me/donations", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }));
    setOpen(false);
  });
  if (!open) return <div><button className="btn plain" onClick={() => setOpen(true)}>{t("Add a past donation", "আগের রক্তদান যোগ করুন")}</button></div>;
  return <form className="stack" onSubmit={form.onSubmit}><div className="two">
    <Field label={t("Date", "তারিখ")}>{(p) => <input {...p} type="date" name="donation_date" max={new Date().toISOString().slice(0, 10)} required />}</Field>
    <Field label={t("Type", "ধরন")}>{(p) => <select {...p} name="donation_type">{Object.entries(DONATION_TYPE).map(([k, v]) => <option key={k} value={k}>{pair(v)}</option>)}</select>}</Field></div>
    <Field label={t("Where (optional)", "কোথায় (ঐচ্ছিক)")}>{(p) => <input {...p} name="place" maxLength={160} />}</Field>
    <ErrorBox error={form.error} /><div className="row"><button className="btn" disabled={form.busy}>{t("Save donation", "রক্তদান সংরক্ষণ করুন")}</button><button type="button" className="btn plain" onClick={() => setOpen(false)}>{t("Cancel", "বাতিল")}</button></div></form>;
}

function Donor({ user }) {
  const { t, pair, areaName, day, time, num } = useLang();
  const { data: d, error, setData } = useLoad("/me/donor");
  const alerts = useLoad("/me/alerts", 30).data;
  if (!d) return <Loading error={error} />;
  const waiting = (alerts || []).filter((a) => ["notifying", "responses_received"].includes(a.status));
  return <div className="dash"><div className="stack">
    <section className="panel who">
      <div className="drop-group"><svg viewBox="0 0 80 100" role="img" aria-label={showGroup(d.blood_group)}><path d="M40 2S4 44 4 64a36 34 0 0 0 72 0C76 44 40 2 40 2Z" fill="#DC2626" /><text x="40" y="75" textAnchor="middle" fill="#fff" fontSize="28" fontWeight="800">{showGroup(d.blood_group)}</text></svg></div>
      <div className="grow stack tight"><h2>{user.name}</h2><div className="row"><Badge of={VERIFY_STATUS} value={d.verification_status} /><span>{areaName(d.area)}</span></div>
        {d.badges.length > 0 && <div className="row">{d.badges.map((b) => <span className="badge" key={b}><Award size={18} aria-hidden="true" />{pair(BADGES[b])}</span>)}</div>}</div>
    </section>
    {["unverified", "rejected"].includes(d.verification_status) && <section className="note stack"><p><strong>{d.verification_status === "rejected" ? t("Your documents need a change.", "আপনার কাগজপত্রে পরিবর্তন দরকার।") : t("Verify your profile to receive emergency alerts.", "জরুরি অ্যালার্ট পেতে প্রোফাইল যাচাই করুন।")}</strong> {d.review_note}</p><div><Link className="btn" href="/verify"><ShieldCheck size={20} aria-hidden="true" />{t("Verify my profile", "প্রোফাইল যাচাই করুন")}</Link></div></section>}
    {d.verification_status === "pending" && <p className="note">{t("Our team is reviewing your documents. We'll notify you when it's done.", "আমাদের দল আপনার কাগজপত্র দেখছে। শেষ হলে জানাব।")}</p>}
    <section className="panel stack"><h2>{t("Are you available?", "আপনি কি প্রস্তুত?")}</h2>
      <div className="choice" role="group">{Object.entries(AVAILABILITY).map(([k, v]) => <Action key={k} className="" aria-pressed={d.availability === k} onAct={async () => setData(await api("/me/donor", { method: "PATCH", body: { availability: k } }))}>{pair(v)}</Action>)}</div>
      <p className="muted" role="status">{d.availability !== "available" ? t("You won't get emergency alerts until you switch back to Available.", "আবার প্রস্তুত না করা পর্যন্ত জরুরি অ্যালার্ট পাবেন না।") : d.emergency_consent ? t("You'll get alerts for matching requests nearby.", "কাছের উপযুক্ত অনুরোধের অ্যালার্ট পাবেন।") : t("Emergency alerts are off in your settings.", "সেটিংসে জরুরি অ্যালার্ট বন্ধ আছে।")}</p></section>
    {waiting.length > 0 && <section className="stack"><h2>{t("Requests for you", "আপনার জন্য অনুরোধ")}</h2><ul className="list panel">{waiting.map((a) => <li key={a.request_id}><span className={`avatar ${a.urgency === "urgent" ? "red" : ""}`}>{showGroup(a.blood_group)}</span><div className="grow"><strong>{a.hospital}</strong><div className="muted">{areaName(a.area)}, {time(a.required_at)}</div></div>{a.response === "accepted" && <span className="badge green">{t("You said yes", "আপনি রাজি")}</span>}{a.response === "declined" && <span className="badge">{t("Not this time", "এবার নয়")}</span>}<Link className="btn slim" href={`/requests/${a.request_id}`}>{t("Open", "খুলুন")}</Link></li>)}</ul></section>}
    <section className="panel stack"><h2 className="row" style={{ gap: 10 }}><History aria-hidden="true" />{t("Donation history", "রক্তদানের ইতিহাস")}</h2>
      {d.donations.length ? <ul className="list">{d.donations.map((x) => <li key={x.id}><div className="grow"><strong>{day(x.date)}</strong><div className="muted">{pair(DONATION_TYPE[x.type])}{x.place && `, ${x.place}`}</div></div><span className={`badge ${x.status === "confirmed" ? "green" : ""}`}>{x.status === "confirmed" ? t("Confirmed", "নিশ্চিত") : t("Added by you", "আপনার যোগ করা")}</span>{x.status !== "confirmed" && <Action className="icon-btn" aria-label={t("Remove donation", "রক্তদান মুছুন")} confirm={t("Remove this donation?", "এই রক্তদান মুছবেন?")} onAct={async () => setData(await api(`/me/donations/${x.id}`, { method: "DELETE" }))}><Trash2 size={20} /></Action>}</li>)}</ul> : <p className="muted">{t("No donations recorded yet.", "এখনও কোনো রক্তদান যোগ করা হয়নি।")}</p>}
      <AddDonation onDone={setData} /></section>
  </div>
  <aside className="stack"><section className="panel navy stack"><h2>{t("Donation readiness", "রক্তদানের প্রস্তুতি")}</h2>
    <p>{t("Last donation:", "শেষ রক্তদান:")} <strong>{d.last_donation_date ? day(d.last_donation_date) : t("none recorded", "নেই")}</strong></p>
    {d.reminder_date && <p>{t("Reminder date:", "মনে করানোর তারিখ:")} <strong>{day(d.reminder_date)}</strong></p>}
    <p>{d.may_be_ready ? t("You may be eligible for screening.", "আপনি স্ক্রিনিংয়ের জন্য উপযুক্ত হতে পারেন।") : t("Please rest until your reminder date.", "মনে করানোর তারিখ পর্যন্ত বিশ্রাম নিন।")} {t("Medical staff make the final decision.", "চূড়ান্ত সিদ্ধান্ত চিকিৎসাকর্মীদের।")}</p></section>
    <Link className="btn plain" href="/settings"><Settings size={20} aria-hidden="true" />{t("Edit profile and alerts", "প্রোফাইল ও অ্যালার্ট বদলান")}</Link></aside></div>;
}

export default function Dashboard() {
  const { t } = useLang();
  const user = useMember();
  if (!user) return <div className="wrap section"><Loading /></div>;
  return <><PageTitle title={t("Your dashboard", "আপনার ড্যাশবোর্ড")} /><div className="wrap section stack" style={{ gap: 40 }}>
    {user.is_donor ? <Donor user={user} /> : <JoinDonor />}
    <section className="stack"><h2>{t("Your blood requests", "আপনার রক্তের অনুরোধ")}</h2><MyRequests /></section>
    {!user.is_donor && <div><Link className="btn plain" href="/settings">{t("Edit profile", "প্রোফাইল বদলান")}</Link></div>}
  </div></>;
}
