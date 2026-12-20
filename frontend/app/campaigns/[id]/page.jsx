"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth, useLang, useLoad } from "@/components/providers";
import { Action, Badge, Empty, Loading, PageTitle } from "@/components/ui";
import { CAMPAIGN_STATUS, showGroup } from "@/lib/labels";

export default function Campaign() {
  const { id } = useParams();
  const { t, time, areaName, num } = useLang();
  const { user } = useAuth();
  const { data: c, error, setData } = useLoad(user === undefined ? null : `/campaigns/${id}`);
  if (!c) return <div className="wrap section">{error?.status === 404 ? <Empty title={t("This camp isn't available", "এই ক্যাম্পটি পাওয়া যাচ্ছে না")} /> : <Loading error={error} />}</div>;
  const left = Math.max(0, c.capacity - c.registered);
  const ended = new Date(c.ends_at) < new Date();
  return <><PageTitle title={c.title} text={`${c.venue}, ${areaName(c.area)}`} /><div className="wrap section dash">
    <section className="panel stack"><div className="row"><Badge of={CAMPAIGN_STATUS} value={c.status} /></div><p><strong>{time(c.starts_at)}</strong> {t("to", "থেকে")} <strong>{time(c.ends_at)}</strong></p><p style={{ whiteSpace: "pre-line" }}>{c.description}</p><p className="muted">{t(`Organized by ${c.organizer}`, `আয়োজক: ${c.organizer}`)}</p></section>
    <aside className="stack"><section className="panel stack"><h2>{t(`${left} places left`, `${num(left)}টি জায়গা বাকি`)}</h2>
      {c.status === "approved" && !ended && (!user ? <Link className="btn red" href={`/login?next=/campaigns/${id}`}>{t("Log in to register", "নিবন্ধনের জন্য লগ ইন করুন")}</Link>
        : c.i_am_registered ? <><p className="ok">{t("Your place is saved", "আপনার নাম লেখা হয়েছে")}</p><Action className="btn plain" onAct={async () => setData(await api(`/campaigns/${id}/register`, { method: "DELETE" }))}>{t("Give up my place", "নাম বাতিল করুন")}</Action></>
        : <><p className="small muted">{t("The organizer will see your name, phone number and blood group.", "আয়োজক আপনার নাম, ফোন নম্বর ও রক্তের গ্রুপ দেখতে পাবেন।")}</p><Action className="btn red" disabled={!left} onAct={async () => setData(await api(`/campaigns/${id}/register`, { method: "POST" }))}>{t("Save my place", "নাম লেখান")}</Action></>)}
      {c.can_manage && ["pending", "approved"].includes(c.status) && <Action className="btn plain" confirm={t("Cancel this camp?", "ক্যাম্পটি বাতিল করবেন?")} onAct={async () => setData(await api(`/campaigns/${id}/cancel`, { method: "POST" }))}>{t("Cancel camp", "ক্যাম্প বাতিল করুন")}</Action>}</section></aside>
    {c.people?.length > 0 && <section className="panel stack"><h2>{t("Registered people", "নিবন্ধিত ব্যক্তি")}</h2><div className="table"><table><thead><tr><th>{t("Name", "নাম")}</th><th>{t("Phone", "ফোন")}</th><th>{t("Group", "গ্রুপ")}</th></tr></thead><tbody>{c.people.map((p, i) => <tr key={i}><td>{p.name}</td><td>{p.phone}</td><td>{showGroup(p.blood_group)}</td></tr>)}</tbody></table></div></section>}
  </div></>;
}
