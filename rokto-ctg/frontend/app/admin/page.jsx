"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText } from "lucide-react";
import { api } from "@/lib/api";
import { useLang, useLoad, useMember } from "@/components/providers";
import { Action, AreaSelect, Badge, Check, Empty, ErrorBox, Field, Loading, PageTitle, useForm } from "@/components/ui";
import { REQUEST_STATUS, ROLES, showGroup, VERIFY_STATUS } from "@/lib/labels";

const post = (path, body, method = "POST") => api(`/admin${path}`, { method, body });

function Note({ id, value, set, label }) {
  return <div className="field" style={{ flexBasis: "100%" }}><label htmlFor={id}>{label}</label><input id={id} value={value} onChange={(e) => set(e.target.value)} maxLength={500} /></div>;
}

function Overview() {
  const { t, num, pair, day, areaName } = useLang();
  const { data: a, error } = useLoad("/admin/analytics", 60);
  if (!a) return <Loading error={error} />;
  const pct = (v) => (v === null ? t("No data", "তথ্য নেই") : `${num(v)}%`);
  const top = Math.max(1, ...a.donors_by_group.map((g) => g.count)), topDay = Math.max(1, ...a.requests_by_day.map((d) => d.count)), topArea = Math.max(1, ...a.requests_by_area.map((d) => d.count));
  const cards = [
    [num(a.verified_donors), t("verified donors", "যাচাইকৃত রক্তদাতা")], [num(a.available_donors), t("available now", "এখন প্রস্তুত")], [num(a.open_requests), t("open requests", "চালু অনুরোধ")],
    [num(a.fulfilled_requests), t("fulfilled requests", "সম্পন্ন অনুরোধ")], [num(a.confirmed_donations), t("confirmed donations", "নিশ্চিত রক্তদান")], [a.median_minutes_to_response === null ? t("No data", "তথ্য নেই") : t(`${a.median_minutes_to_response} min`, `${num(a.median_minutes_to_response)} মিনিট`), t("typical time to first response", "প্রথম সাড়ার সাধারণ সময়")],
    [pct(a.fulfilment_rate), t("of closed requests fulfilled", "বন্ধ অনুরোধ সম্পন্ন")], [pct(a.response_rate), t("of alerted donors answered", "অ্যালার্ট পাওয়া রক্তদাতা উত্তর দিয়েছেন")], [pct(a.delivery_rate), t("of emails and pushes delivered", "ইমেইল ও পুশ পৌঁছেছে")],
  ];
  return <div className="stack"><div className="panel"><div className="three">{cards.map(([v, l]) => <div key={l}><b style={{ fontSize: String(v).length > 6 ? 24 : undefined }}>{v}</b><span>{l}</span></div>)}</div></div>
    <div className="charts"><section className="panel stack"><h2>{t("Verified donors by group", "গ্রুপ অনুযায়ী যাচাইকৃত রক্তদাতা")}</h2><div className="bars">{a.donors_by_group.map((g) => [<span key="a">{showGroup(g.group)}</span>, <span key="b" className="track-bar"><i style={{ width: `${(g.count / top) * 100}%` }} /></span>, <b key="c">{num(g.count)}</b>])}</div></section>
      <section className="panel stack"><h2>{t("Requests, last 14 days", "অনুরোধ, শেষ ১৪ দিন")}</h2><div className="cols">{a.requests_by_day.map((d) => <div key={d.day} title={`${day(d.day)}: ${d.count}`}><span>{d.count ? num(d.count) : ""}</span><i style={{ height: `${(d.count / topDay) * 80}%` }} /></div>)}</div><div className="row spread small muted"><span>{day(a.requests_by_day[0].day)}</span><span>{day(a.requests_by_day.at(-1).day)}</span></div></section>
      <section className="panel stack"><h2>{t("Requests by area", "এলাকা অনুযায়ী অনুরোধ")}</h2>{a.requests_by_area.length ? <div className="bars">{a.requests_by_area.map((g) => [<span key="a">{areaName(g)}</span>, <span key="b" className="track-bar"><i style={{ width: `${(g.count / topArea) * 100}%` }} /></span>, <b key="c">{num(g.count)}</b>])}</div> : <p className="muted">{t("No requests yet.", "এখনও অনুরোধ নেই।")}</p>}</section>
      <section className="panel stack"><h2>{t("All requests by status", "অবস্থা অনুযায়ী সব অনুরোধ")}</h2><ul className="list">{Object.keys(REQUEST_STATUS).map((s) => <li key={s} style={{ padding: "8px 0" }}><span className="grow"><Badge of={REQUEST_STATUS} value={s} /></span><b>{num(a.requests_by_status[s] || 0)}</b></li>)}</ul>{a.report_rate !== null && <p className="muted small">{t(`${a.report_rate}% of requests were reported.`, `${num(a.report_rate)}% অনুরোধ রিপোর্ট হয়েছে।`)}</p>}</section></div></div>;
}

function VerifyItem({ s, reload }) {
  const { t, areaName, day, time } = useLang();
  const [note, setNote] = useState("");
  const decide = (decision) => async () => { await post(`/verifications/${s.id}`, { decision, note }); await reload(); };
  return <li className="panel stack"><div className="row spread"><h3>{s.name}</h3><span className="badge red">{showGroup(s.blood_group)}</span></div>
    <p>{t("Born", "জন্ম")} {s.date_of_birth ? day(s.date_of_birth) : "?"}, {areaName(s.area)}<br />{s.phone}, {s.email}<br /><span className="muted">{t("Sent", "পাঠানো")} {time(s.created_at)}</span></p>
    <div className="row">{s.documents.map((d) => <a key={d.id} className="btn plain slim" href={`/api/admin/documents/${d.id}`} target="_blank" rel="noreferrer"><FileText size={18} aria-hidden="true" />{d.type === "identity" ? t("Open identity document", "পরিচয়পত্র খুলুন") : t("Open blood group proof", "রক্তের গ্রুপের প্রমাণ খুলুন")}</a>)}</div>
    <Note id={`v${s.id}`} value={note} set={setNote} label={t("Note (needed if you reject)", "নোট (বাতিল করলে আবশ্যক)")} />
    <div className="row"><Action className="btn" onAct={decide("verified")} confirm={t("Do the name, photo and blood group match?", "নাম, ছবি ও রক্তের গ্রুপ মিলেছে?")}>{t("Approve donor", "রক্তদাতা অনুমোদন করুন")}</Action><Action className="btn plain" onAct={decide("rejected")}>{t("Ask for changes", "পরিবর্তন চান")}</Action></div></li>;
}

function RequestItem({ r, reload, view }) {
  const { t, areaName, time, num } = useLang();
  const [note, setNote] = useState("");
  const act = (action) => async () => { await post(`/requests/${r.id}`, { action, note }); await reload(); };
  const flags = { same_phone_other_account: t("This phone number is on another account's open request", "এই ফোন নম্বর অন্য অ্যাকাউন্টের চালু অনুরোধেও আছে"), new_account: t("Account is less than 15 minutes old", "অ্যাকাউন্ট ১৫ মিনিটেরও নতুন") };
  return <li className="panel stack"><div className="row spread"><h3>{showGroup(r.blood_group)}, {t(`${r.quantity} ${r.quantity === 1 ? "bag" : "bags"}`, `${num(r.quantity)} ব্যাগ`)}, {areaName(r.area)}</h3><div className="row">{r.urgency === "urgent" && <span className="badge red">{t("Urgent", "জরুরি")}</span>}<Badge of={REQUEST_STATUS} value={r.status} /></div></div>
    <p>{r.hospital}<br />{t("Needed by", "প্রয়োজন")} {time(r.required_at)}<br />{r.contact_name}{r.contact_phone && <>, <a href={`tel:${r.contact_phone}`}>{r.contact_phone}</a></>}<br /><span className="muted">{t("Requested by", "অনুরোধকারী")} {r.requester}</span></p>
    {r.details && <p>{r.details}</p>}{view === "queue" && r.flags.map((f) => <p className="note" key={f}>{flags[f] || f}</p>)}
    {view !== "queue" && <p className="muted">{t(`${r.summary.notified} alerted, ${r.summary.interested} offered, ${r.summary.confirmed} confirmed`, `${num(r.summary.notified)} জানানো, ${num(r.summary.interested)} রাজি, ${num(r.summary.confirmed)} নিশ্চিত`)}</p>}{r.moderation_note && <p className="muted">{r.moderation_note}</p>}
    {view !== "closed" && <><Note id={`r${r.id}`} value={note} set={setNote} label={t("Reason (needed if you close it)", "কারণ (বন্ধ করলে আবশ্যক)")} /><div className="row">{view === "queue" && <Action className="btn" onAct={act("approve")}>{t("Approve and alert donors", "অনুমোদন করে রক্তদাতাদের জানান")}</Action>}{r.status === "pending" && <Action className="btn plain" onAct={act("start")}>{t("Mark as being checked", "যাচাই চলছে দেখান")}</Action>}<Action className="btn plain" onAct={act("reject")} confirm={t("Close this request?", "অনুরোধটি বন্ধ করবেন?")}>{t("Close request", "অনুরোধ বন্ধ করুন")}</Action></div></>}</li>;
}

function Items({ path, Item, empty, ...rest }) {
  const { data, error, reload } = useLoad(path, 30);
  if (!data) return <Loading error={error} />;
  if (!data.length) return <Empty title={empty} />;
  return <ul className="stack" style={{ listStyle: "none", margin: 0, padding: 0 }}>{data.map((x) => <Item key={x.id} {...{ s: x, r: x }} reload={reload} {...rest} />)}</ul>;
}

function Requests() {
  const { t } = useLang();
  const [view, setView] = useState("queue");
  return <div className="stack"><div className="choice" role="group">{[["queue", t("To check", "যাচাই বাকি")], ["active", t("Active", "চালু")], ["closed", t("Closed", "বন্ধ")]].map(([k, l]) => <button key={k} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}</div><Items key={view} path={`/admin/requests?view=${view}`} Item={RequestItem} view={view} empty={t("Nothing here", "এখানে কিছু নেই")} /></div>;
}

function ReportItem({ r, reload }) {
  const { t, time } = useLang();
  const [note, setNote] = useState("");
  const act = (status) => async () => { await post(`/reports/${r.id}`, { status, action_taken: note }); await reload(); };
  return <li className="panel stack"><h3>{r.target_type === "contact" ? t("Contact message", "যোগাযোগ বার্তা") : t(`Report about ${r.target_type} ${r.target_id}`, `রিপোর্ট: ${r.target_type} ${r.target_id}`)}</h3><p>{r.reason}</p><p className="muted">{r.reporter || t("Visitor", "দর্শনার্থী")}{r.contact && <>, <a href={`mailto:${r.contact}`}>{r.contact}</a></>}, {time(r.created_at)}</p>{r.target_id && <div><a className="btn plain slim" href={`/${r.target_type}s/${r.target_id}`}>{t("Open it", "খুলুন")}</a></div>}
    <Note id={`p${r.id}`} value={note} set={setNote} label={t("What did you do?", "কী ব্যবস্থা নিলেন?")} /><div className="row"><Action onAct={act("resolved")}>{t("Mark as resolved", "সমাধান হয়েছে")}</Action><Action className="btn plain" onAct={act("dismissed")}>{t("Dismiss", "বাদ দিন")}</Action></div></li>;
}

function CampaignItem({ r, reload }) {
  const { t, time, areaName } = useLang();
  const act = (status) => async () => { await post(`/campaigns/${r.id}`, { status }); await reload(); };
  return <li className="panel stack"><h3>{r.title}</h3><p>{time(r.starts_at)}, {r.venue}, {areaName(r.area)}<br />{t("Organizer", "আয়োজক")}: {r.organizer}</p><p>{r.description}</p><div className="row"><Action onAct={act("approved")}>{t("Approve camp", "ক্যাম্প অনুমোদন করুন")}</Action><Action className="btn plain" onAct={act("rejected")}>{t("Don't approve", "অনুমোদন নয়")}</Action></div></li>;
}

function Users({ me }) {
  const { t, pair } = useLang();
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const { data, error, reload } = useLoad(`/admin/users?search=${encodeURIComponent(search)}`);
  const [failed, setFailed] = useState(null);
  const role = async (u, value) => {
    if (!window.confirm(t(`Give ${u.name} the role ${ROLES[value][0]}?`, `${u.name}-কে ${ROLES[value][1]} করবেন?`))) return;
    setFailed(null);
    await post(`/users/${u.id}`, { role: value }, "PATCH").then(reload).catch(setFailed);
  };
  return <div className="stack"><form className="ask" onSubmit={(e) => { e.preventDefault(); setSearch(typed); }}><input aria-label={t("Search name, email or phone", "নাম, ইমেইল বা ফোন খুঁজুন")} placeholder={t("Name, email or phone", "নাম, ইমেইল বা ফোন")} value={typed} onChange={(e) => setTyped(e.target.value)} /><button className="btn">{t("Search", "খুঁজুন")}</button></form><ErrorBox error={failed} />
    {!data ? <Loading error={error} /> : <ul className="list panel">{data.map((u) => <li key={u.id}><div className="grow"><strong>{u.name}</strong> {u.account_status === "suspended" && <span className="badge red">{t("Suspended", "স্থগিত")}</span>}<div className="muted small">{u.email}{u.phone && `, ${u.phone}`}</div></div>{u.blood_group && <span className="row" style={{ gap: 8 }}><b>{showGroup(u.blood_group)}</b><Badge of={VERIFY_STATUS} value={u.verification_status} /></span>}
      <select aria-label={t(`Role of ${u.name}`, `${u.name}-এর ভূমিকা`)} style={{ width: 150 }} value={u.role} disabled={u.id === me.id} onChange={(e) => role(u, e.target.value)}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{pair(v)}</option>)}</select>
      {u.id !== me.id && <Action className="btn plain slim" confirm={u.account_status === "active" ? t(`Suspend ${u.name}? Their open requests will close.`, `${u.name}-কে স্থগিত করবেন? তাঁর চালু অনুরোধ বন্ধ হবে।`) : undefined} onAct={async () => { await post(`/users/${u.id}`, { account_status: u.account_status === "active" ? "suspended" : "active" }, "PATCH"); await reload(); }}>{u.account_status === "active" ? t("Suspend", "স্থগিত করুন") : t("Restore", "চালু করুন")}</Action>}</li>)}</ul>}</div>;
}

function HospitalForm({ h, done }) {
  const { t } = useLang();
  const [area, setArea] = useState(h.area?.id || "");
  const [verified, setVerified] = useState(!!h.verified);
  const form = useForm(async (e) => { await post(`/hospitals/${h.id || 0}`, { ...Object.fromEntries(new FormData(e.target)), area_id: Number(area), verified }, "PUT"); done(); });
  return <form className="stack" style={{ flexBasis: "100%" }} onSubmit={form.onSubmit}><div className="two"><Field label={t("Name (English)", "নাম (ইংরেজি)")}>{(p) => <input {...p} name="name" defaultValue={h.name} required minLength={3} maxLength={160} />}</Field><Field label={t("Name (Bangla)", "নাম (বাংলা)")}>{(p) => <input {...p} name="name_bn" defaultValue={h.name_bn} maxLength={160} />}</Field><Field label={t("Type", "ধরন")}>{(p) => <select {...p} name="kind" defaultValue={h.kind}><option value="hospital">{t("Hospital", "হাসপাতাল")}</option><option value="blood_bank">{t("Blood bank", "ব্লাড ব্যাংক")}</option></select>}</Field><Field label={t("Area", "এলাকা")}>{(p) => <AreaSelect {...p} value={area} onChange={setArea} required />}</Field><Field label={t("Address", "ঠিকানা")}>{(p) => <input {...p} name="address" defaultValue={h.address} maxLength={250} />}</Field><Field label={t("Phone", "ফোন")}>{(p) => <input {...p} name="phone" defaultValue={h.phone} maxLength={60} />}</Field></div><Check checked={verified} onChange={setVerified}>{t("I called this number and it is correct. Show it to everyone.", "আমি এই নম্বরে ফোন করে নিশ্চিত হয়েছি। সবাইকে দেখান।")}</Check><ErrorBox error={form.error} /><div className="row"><button className="btn" disabled={form.busy}>{t("Save hospital", "হাসপাতাল সংরক্ষণ করুন")}</button><button type="button" className="btn plain" onClick={done}>{t("Cancel", "বাতিল")}</button></div></form>;
}

function Hospitals() {
  const { t, areaName } = useLang();
  const { data, error, reload } = useLoad("/admin/hospitals");
  const [edit, setEdit] = useState(null);
  const done = () => { setEdit(null); reload(); };
  if (!data) return <Loading error={error} />;
  return <div className="stack">{edit === 0 ? <div className="panel"><HospitalForm h={{}} done={done} /></div> : <div><button className="btn" onClick={() => setEdit(0)}>{t("Add a hospital", "হাসপাতাল যোগ করুন")}</button></div>}
    <ul className="list panel">{data.map((h) => <li key={h.id}>{edit === h.id ? <HospitalForm h={h} done={done} /> : <><div className="grow"><strong>{h.name}</strong><div className="muted">{areaName(h.area)}{h.phone && `, ${h.phone}`}</div></div><span className={`badge ${h.verified ? "green" : "amber"}`}>{h.verified ? t("Public", "প্রকাশিত") : t("Hidden until checked", "যাচাই না হওয়া পর্যন্ত গোপন")}</span><button className="btn plain slim" onClick={() => setEdit(h.id)}>{t("Edit", "বদলান")}</button><Action className="btn plain slim" confirm={t(`Remove ${h.name}?`, `${h.name} মুছবেন?`)} onAct={async () => { await post(`/hospitals/${h.id}`, undefined, "DELETE"); await reload(); }}>{t("Remove", "মুছুন")}</Action></>}</li>)}</ul></div>;
}

function Policy() {
  const { t } = useLang();
  const { data, error, reload } = useLoad("/admin/settings");
  const [compatible, setCompatible] = useState(null);
  const [saved, setSaved] = useState("");
  const numbers = (form) => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, k === "approved_by" ? v : Number(v)]));
  const policy = useForm(async (e) => { setSaved(""); await post("/settings/policy", { ...numbers(e.target), allow_compatible: compatible ?? data.policy.allow_compatible }, "PUT"); await reload(); setSaved("policy"); });
  const matching = useForm(async (e) => { setSaved(""); await post("/settings/matching", numbers(e.target), "PUT"); await reload(); setSaved("matching"); });
  if (!data) return <Loading error={error} />;
  const N = ({ name, from, label, hint, ...p }) => <Field label={label} hint={hint}>{(x) => <input {...x} type="number" name={name} defaultValue={data[from][name]} required {...p} />}</Field>;
  const ok = <p className="ok" role="status">{t("Saved", "সংরক্ষিত হয়েছে")}</p>;
  return <div className="stack"><form className="panel stack" onSubmit={policy.onSubmit}><h2>{t("Donation policy", "রক্তদান নীতি")}</h2>
    {!data.policy.approved_by ? <p className="note">{t("No medical reviewer is recorded yet. Ask a qualified doctor to confirm these numbers before real people use the site.", "এখনও কোনো চিকিৎসা পর্যালোচকের নাম নেই। সাধারণ মানুষ ব্যবহারের আগে একজন যোগ্য চিকিৎসকের কাছ থেকে সংখ্যাগুলো নিশ্চিত করুন।")}</p> : <p className="ok">{t(`Reviewed by ${data.policy.approved_by} on ${data.policy.approved_on}`, `পর্যালোচনা: ${data.policy.approved_by}, ${data.policy.approved_on}`)}</p>}
    <div className="two">{N({ from: "policy", name: "interval_days", label: t("Days between donations", "দুই রক্তদানের মাঝে দিন"), min: 56, max: 365 })}{N({ from: "policy", name: "min_age", label: t("Youngest age", "সর্বনিম্ন বয়স"), min: 18, max: 25 })}{N({ from: "policy", name: "max_age", label: t("Oldest age", "সর্বোচ্চ বয়স"), min: 45, max: 75 })}</div>
    <Check checked={compatible ?? data.policy.allow_compatible} onChange={setCompatible}>{t("Also alert donors with a compatible group, not only the same group", "একই গ্রুপ ছাড়াও সামঞ্জস্যপূর্ণ গ্রুপের রক্তদাতাদের জানান")}</Check>
    <Field label={t("Reviewed by (name and title)", "পর্যালোচক (নাম ও পদবি)")}>{(p) => <input {...p} name="approved_by" defaultValue={data.policy.approved_by} maxLength={160} />}</Field><ErrorBox error={policy.error} />{saved === "policy" && ok}<div><button className="btn" disabled={policy.busy}>{t("Save policy", "নীতি সংরক্ষণ করুন")}</button></div></form>
    <form className="panel stack" onSubmit={matching.onSubmit}><h2>{t("Matching", "মিল খোঁজা")}</h2><div className="two">{N({ from: "matching", name: "start_km", label: t("First search distance (km)", "প্রথম খোঁজার দূরত্ব (কিমি)"), min: 1, max: 20 })}{N({ from: "matching", name: "step_km", label: t("Widen by (km)", "প্রতিবার বাড়বে (কিমি)"), min: 1, max: 20 })}{N({ from: "matching", name: "max_km", label: t("Widest distance (km)", "সর্বোচ্চ দূরত্ব (কিমি)"), min: 1, max: 60 })}{N({ from: "matching", name: "wait_minutes", label: t("Minutes before widening", "বাড়ানোর আগে মিনিট"), min: 2, max: 240 })}{N({ from: "matching", name: "batch_size", label: t("Donors alerted at a time", "একবারে কতজনকে জানাবে"), min: 1, max: 200 })}{N({ from: "matching", name: "daily_alert_cap", label: t("Most alerts per donor a day", "দিনে একজনকে সর্বোচ্চ অ্যালার্ট"), min: 1, max: 20 })}</div><ErrorBox error={matching.error} />{saved === "matching" && ok}<div><button className="btn" disabled={matching.busy}>{t("Save matching", "মিল খোঁজা সংরক্ষণ করুন")}</button></div></form></div>;
}

function Audit() {
  const { t, time } = useLang();
  const { data, error } = useLoad("/admin/audit");
  if (!data) return <Loading error={error} />;
  if (!data.length) return <Empty title={t("No actions recorded yet", "এখনও কোনো কাজের রেকর্ড নেই")} />;
  return <div className="panel table"><table><thead><tr><th>{t("When", "কখন")}</th><th>{t("Who", "কে")}</th><th>{t("Action", "কাজ")}</th><th>{t("Details", "বিস্তারিত")}</th></tr></thead><tbody>{data.map((a) => <tr key={a.id}><td>{time(a.created_at)}</td><td>{a.actor}</td><td>{a.action.replaceAll("_", " ")}<br /><span className="muted small">{a.target_type} {a.target_id}</span></td><td>{a.details}</td></tr>)}</tbody></table></div>;
}

function Admin() {
  const { t, num } = useLang();
  const me = useMember(["admin", "verifier"]);
  const router = useRouter();
  const tab = useSearchParams().get("tab") || "overview";
  const waiting = useLoad(me ? "/admin/analytics" : null, 60).data?.waiting || {};
  const tabs = [["overview", t("Overview", "সারসংক্ষেপ")], ["requests", t("Requests", "অনুরোধ"), waiting.requests], ["verify", t("Donors to verify", "যাচাই বাকি"), waiting.verifications], ["reports", t("Reports", "রিপোর্ট"), waiting.reports],
    ...(me?.role === "admin" ? [["campaigns", t("Camps", "ক্যাম্প"), waiting.campaigns], ["users", t("Users", "ব্যবহারকারী")], ["hospitals", t("Hospitals", "হাসপাতাল")], ["policy", t("Policy", "নীতি")], ["audit", t("Audit log", "কাজের রেকর্ড")]] : [])];
  const empty = t("All done. Nothing is waiting.", "সব শেষ। কিছু বাকি নেই।");
  return <><PageTitle title={t("Admin", "অ্যাডমিন")} /><div className="wrap section stack">{!me ? <Loading /> : <>
    <div className="tabs" role="group" aria-label={t("Admin sections", "অ্যাডমিন বিভাগ")}>{tabs.map(([k, l, n]) => <button key={k} aria-pressed={tab === k} onClick={() => router.replace(`/admin?tab=${k}`, { scroll: false })}>{l}{n > 0 && <i>{num(n)}</i>}</button>)}</div>
    {tab === "overview" && <Overview />}{tab === "requests" && <Requests />}
    {tab === "verify" && <Items path="/admin/verifications" Item={VerifyItem} empty={empty} />}{tab === "reports" && <Items path="/admin/reports" Item={ReportItem} empty={empty} />}
    {me.role === "admin" && <>{tab === "campaigns" && <Items path="/admin/campaigns" Item={CampaignItem} empty={empty} />}{tab === "users" && <Users me={me} />}{tab === "hospitals" && <Hospitals />}{tab === "policy" && <Policy />}{tab === "audit" && <Audit />}</>}
  </>}</div></>;
}
export default function Page() { return <Suspense><Admin /></Suspense>; }
