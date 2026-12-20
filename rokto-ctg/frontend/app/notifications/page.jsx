"use client";
import { useEffect } from "react";
import Link from "next/link";
import { BellRing, Building2, CalendarCheck, ClipboardCheck, Droplet, UserRound } from "lucide-react";
import { api } from "@/lib/api";
import { useLang, useLoad, useMember } from "@/components/providers";
import { Empty, Loading, PageTitle } from "@/components/ui";

const ICONS = { emergency: BellRing, reminder: CalendarCheck, request_update: Droplet, campaign: Building2, staff: ClipboardCheck, account: UserRound };

export default function Notifications() {
  const { t, time } = useLang();
  const user = useMember();
  const { data, error } = useLoad(user ? "/me/notifications" : null);
  useEffect(() => { if (data?.some((n) => !n.read)) api("/me/notifications/read", { method: "POST" }).catch(() => {}); }, [data]);
  return <><PageTitle title={t("Notifications", "নোটিফিকেশন")} /><div className="wrap narrow section">
    {!data ? <Loading error={error} /> : !data.length ? <Empty title={t("Nothing new yet", "এখনও নতুন কিছু নেই")}><p>{t("Alerts and updates will appear here.", "অ্যালার্ট ও আপডেট এখানে দেখা যাবে।")}</p></Empty>
      : <ul className="list panel">{data.map((n) => { const Icon = ICONS[n.type] || BellRing; return <li key={n.id}><span className={`avatar ${n.type === "emergency" ? "red" : ""}`} aria-hidden="true"><Icon /></span><div className="grow"><strong>{t(n.title, n.title_bn)}</strong>{!n.read && <> <span className="badge red">{t("New", "নতুন")}</span></>}<p>{t(n.body, n.body_bn)}</p><span className="muted small">{time(n.created_at)}</span></div><Link className="btn plain slim" href={n.link}>{t("Open", "খুলুন")}</Link></li>; })}</ul>}
  </div></>;
}
