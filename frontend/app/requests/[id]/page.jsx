"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Flag, MapPin, Phone } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth, useLang, useLoad } from "@/components/providers";
import { Action, Badge, Empty, ErrorBox, Field, Loading, useForm } from "@/components/ui";
import { REQUEST_STATUS, showGroup } from "@/lib/labels";

const Call = ({ number }) => <a className="btn slim" href={`tel:${number}`}><Phone size={18} aria-hidden="true" />{number}</a>;

function Track({ r }) {
  const { t, time } = useLang();
  const closed = ["fulfilled", "cancelled", "expired"].includes(r.status);
  const at = { pending: 1, verifying: 1, notifying: 2, responses_received: 3, fulfilled: 5 }[r.status];
  const reached = at ?? (r.first_response_at ? 4 : r.approved_at ? 3 : 2);
  const end = { cancelled: t("Cancelled", "বাতিল"), expired: t("Expired", "মেয়াদ শেষ") }[r.status] || t("Fulfilled", "সম্পন্ন");
  const steps = [
    [t("Submitted", "জমা হয়েছে"), r.created_at, true],
    [t("Checked by our team", "আমাদের দল যাচাই করেছে"), r.approved_at, !!r.approved_at],
    [t("Donors alerted", "রক্তদাতাদের জানানো হয়েছে"), null, r.summary?.notified > 0],
    [t("A donor responded", "রক্তদাতা সাড়া দিয়েছেন"), r.first_response_at, !!r.first_response_at],
    [end, r.closed_at, closed],
  ];
  return <ol className="track">{steps.map(([title, when, done], i) => <li key={i} className={done ? "done" : i === reached && !closed ? "now" : ""}>{title}{when && <small>{time(when)}</small>}</li>)}</ol>;
}

function ReportForm({ id }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const form = useForm(async (e) => {
    await api("/reports", { method: "POST", body: { target_type: "request", target_id: id, reason: new FormData(e.target).get("reason") } });
    setDone(true);
  });
  if (done) return <p className="ok">{t("Thank you. Our team will check it.", "ধন্যবাদ। আমাদের দল এটি দেখবে।")}</p>;
  if (!open) return <button className="text-btn row" style={{ gap: 8 }} onClick={() => setOpen(true)}><Flag size={18} aria-hidden="true" />{t("Report this request", "এই অনুরোধটি রিপোর্ট করুন")}</button>;
  return <form className="stack tight" onSubmit={form.onSubmit}><Field label={t("What's wrong?", "সমস্যা কী?")} hint={t("For example, someone asked for money.", "যেমন, কেউ টাকা চেয়েছেন।")}>{(p) => <textarea {...p} name="reason" required minLength={5} maxLength={1000} />}</Field><ErrorBox error={form.error} /><button className="btn slim" disabled={form.busy}>{t("Send report", "রিপোর্ট পাঠান")}</button></form>;
}

export default function RequestPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { t, areaName, time, num } = useLang();
  const { data: r, error, reload, setData } = useLoad(user === undefined ? null : `/requests/${id}`, 15);
  if (!r) return <div className="wrap section">{error?.status === 404 ? <Empty title={t("This request isn't available", "এই অনুরোধটি পাওয়া যাচ্ছে না")}><p>{t("It may have been closed.", "এটি হয়তো বন্ধ হয়ে গেছে।")}</p><Link className="btn" href="/requests">{t("See open requests", "চালু অনুরোধ দেখুন")}</Link></Empty> : <Loading error={error} />}</div>;
  const post = (path, body) => async () => setData(await api(`/requests/${id}${path}`, { method: "POST", body }));
  const isOpen = ["pending", "verifying", "notifying", "responses_received"].includes(r.status);
  const live = ["notifying", "responses_received"].includes(r.status);
  const owner = r.viewer === "owner", accepted = r.my_response === "accepted";
  return <>
    <div className="page-title"><div className="wrap">
      <div className="row"><Badge of={REQUEST_STATUS} value={r.status} />{r.urgency === "urgent" && isOpen && <span className="badge red">{t("Urgent", "জরুরি")}</span>}</div>
      <h1 style={{ marginTop: 14 }}>{t(`${showGroup(r.blood_group)} blood in ${r.area.name}`, `${r.area.name_bn}-এ ${showGroup(r.blood_group)} রক্ত`)}</h1>
      <p>{t(`${r.quantity} ${r.quantity === 1 ? "bag" : "bags"} needed by ${time(r.required_at)}`, `${time(r.required_at)}-এর মধ্যে ${num(r.quantity)} ব্যাগ প্রয়োজন`)}</p>
    </div></div>
    <div className="wrap section dash">
      <div className="stack">
        {r.moderation_note && <p className="note"><strong>{t("Message from our team:", "আমাদের দলের বার্তা:")}</strong> {r.moderation_note}</p>}
        {owner && ["pending", "verifying"].includes(r.status) && <p className="note">{t("Our team is checking your request. We'll notify you when donors are being alerted.", "আমাদের দল আপনার অনুরোধ যাচাই করছে। রক্তদাতাদের জানানো শুরু হলে আপনাকে জানাব।")}</p>}
        {(r.viewer === "owner" || r.viewer === "staff") && <section className="panel stack"><h2>{t("Matching so far", "এ পর্যন্ত মিল")}</h2>
          <div className="three"><div><b>{num(r.summary.notified)}</b><span>{t("alerted", "জনকে জানানো হয়েছে")}</span></div><div><b>{num(r.summary.interested)}</b><span>{t("offered to help", "জন রাজি")}</span></div><div><b>{num(r.summary.confirmed)}</b><span>{t("confirmed", "জন নিশ্চিত")}</span></div></div>
          {live && !r.summary.interested && <p className="muted">{t("We widen the search every few minutes until someone responds.", "কেউ সাড়া না দেওয়া পর্যন্ত কয়েক মিনিট পরপর আমরা খোঁজার এলাকা বাড়াই।")}</p>}
          {r.donors.length > 0 && <ul className="list">{r.donors.map((d) => <li key={d.match_id}>
            <span className="avatar red">{showGroup(d.blood_group)}</span><div className="grow"><strong>{d.name}</strong><div className="muted">{t(`About ${Math.round(d.distance_km)} km away`, `প্রায় ${num(Math.round(d.distance_km))} কিমি দূরে`)}</div></div>
            {d.phone && <Call number={d.phone} />}
            {d.outcome && <span className={`badge ${d.outcome === "no_contact" ? "grey" : "green"}`}>{{ donated: t("Donated", "রক্ত দিয়েছেন"), connected: t("Contacted", "যোগাযোগ হয়েছে"), no_contact: t("No contact", "যোগাযোগ হয়নি") }[d.outcome]}</span>}
            {owner && d.outcome !== "donated" && r.status !== "cancelled" && <div className="row" style={{ flexBasis: "100%" }}>
              <Action className="btn slim" onAct={post(`/donors/${d.match_id}/outcome`, { outcome: "donated" })} confirm={t("Confirm that this donor gave blood?", "এই রক্তদাতা রক্ত দিয়েছেন, নিশ্চিত করবেন?")}>{t("They donated", "রক্ত দিয়েছেন")}</Action>
              {!d.outcome && <><Action className="btn plain slim" onAct={post(`/donors/${d.match_id}/outcome`, { outcome: "connected" })}>{t("We spoke", "কথা হয়েছে")}</Action><Action className="btn plain slim" onAct={post(`/donors/${d.match_id}/outcome`, { outcome: "no_contact" })}>{t("Couldn't reach them", "যোগাযোগ করা যায়নি")}</Action></>}
            </div>}</li>)}</ul>}
        </section>}
        <section className="panel stack"><h2>{t("Details", "বিস্তারিত")}</h2>
          <p className="row" style={{ gap: 8 }}><MapPin aria-hidden="true" /> {r.hospital ? `${r.hospital}, ${areaName(r.area)}` : areaName(r.area)}</p>
          {r.contact_name && <div className="row"><span>{t("Contact:", "যোগাযোগ:")} <strong>{r.contact_name}</strong></span>{r.contact_phone && accepted && <Call number={r.contact_phone} />}{r.contact_phone && !accepted && <span>{r.contact_phone}</span>}</div>}
          {r.details && <p>{r.details}</p>}
          {!user && <p className="muted">{t("Log in to see the hospital.", "হাসপাতালের নাম দেখতে লগ ইন করুন।")}</p>}
        </section>
        {live && !owner && <section className="panel navy stack">
          <h2>{accepted ? t("Thank you for offering to help", "সাহায্য করতে চাওয়ার জন্য ধন্যবাদ") : t("Can you help?", "আপনি কি সাহায্য করতে পারবেন?")}</h2>
          {accepted ? <><p>{t("Please call the contact person now. Hospital staff will screen you before you donate.", "এখনই যোগাযোগের ব্যক্তিকে ফোন করুন। রক্ত দেওয়ার আগে হাসপাতালের কর্মীরা আপনাকে পরীক্ষা করবেন।")}</p>
            <div className="row">{!r.my_feedback && <><Action className="btn white slim" onAct={post("/feedback", { feedback: "connected" })}>{t("We spoke", "কথা হয়েছে")}</Action><Action className="btn outline-light slim" onAct={post("/feedback", { feedback: "no_contact" })}>{t("Couldn't reach them", "যোগাযোগ করা যায়নি")}</Action></>}<Action className="btn outline-light slim" onAct={post("/respond", { response: "withdrawn" })} confirm={t("Tell the requester you can't come?", "অনুরোধকারীকে জানাবেন যে আপনি আসতে পারছেন না?")}>{t("I can't come", "আসতে পারছি না")}</Action></div></>
            : r.viewer === "donor" || (user?.is_donor) ? <><p>{t("If you say yes, the requester can see your name and phone number until this request closes.", "রাজি হলে অনুরোধ বন্ধ না হওয়া পর্যন্ত অনুরোধকারী আপনার নাম ও ফোন নম্বর দেখতে পাবেন।")}</p>
              <div className="row"><Action className="btn red big" onAct={post("/respond", { response: "accepted" })}>{t("Yes, I can help", "হ্যাঁ, পারব")}</Action>{r.my_response !== "declined" && <Action className="btn outline-light big" onAct={post("/respond", { response: "declined" })}>{t("Not this time", "এবার নয়")}</Action>}</div></>
            : <><p>{t("You need a verified donor profile to respond.", "সাড়া দিতে যাচাইকৃত রক্তদাতা প্রোফাইল প্রয়োজন।")}</p><div className="row"><Link className="btn white" href={user ? "/dashboard" : `/login?next=/requests/${id}`}>{user ? t("Become a donor", "রক্তদাতা হোন") : t("Log in", "লগ ইন")}</Link></div></>}
        </section>}
      </div>
      <aside className="stack">
        {(r.viewer === "owner" || r.viewer === "staff") && <section className="panel stack"><h2>{t("Progress", "অগ্রগতি")}</h2><Track r={r} />
          {owner && isOpen && <div className="stack tight">{live && <Action className="btn" onAct={post("/close", { status: "fulfilled" })} confirm={t("Close this request? Donors will stop getting alerts.", "অনুরোধটি বন্ধ করবেন? রক্তদাতারা আর অ্যালার্ট পাবেন না।")}>{t("We have enough blood", "যথেষ্ট রক্ত পেয়েছি")}</Action>}<Action className="btn plain" onAct={post("/close", { status: "cancelled" })} confirm={t("Cancel this request?", "অনুরোধটি বাতিল করবেন?")}>{t("Cancel request", "অনুরোধ বাতিল করুন")}</Action></div>}</section>}
        <p className="note calm">{t("Donating is voluntary and unpaid. The hospital tests and cross-matches all blood before use.", "রক্তদান স্বেচ্ছামূলক ও বিনামূল্যে। ব্যবহারের আগে হাসপাতাল সব রক্ত পরীক্ষা ও ক্রস-ম্যাচ করে।")}</p>
        {user && !owner && <ReportForm id={Number(id)} />}
        <ErrorBox error={error} />
      </aside>
    </div></>;
}
