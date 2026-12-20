"use client";
import Link from "next/link";
import { useAuth, useLang, useLoad } from "@/components/providers";
import { Badge, Empty, Loading, PageTitle } from "@/components/ui";
import { CAMPAIGN_STATUS } from "@/lib/labels";

export default function Campaigns() {
  const { t, time, areaName, num } = useLang();
  const { user } = useAuth();
  const { data, error } = useLoad("/campaigns");
  const organizer = user && ["organizer", "admin"].includes(user.role);
  return <><PageTitle title={t("Donation camps", "রক্তদান ক্যাম্প")} text={t("Find a blood donation event near you and save your place.", "কাছের রক্তদান অনুষ্ঠান খুঁজুন এবং নাম লেখান।")}>{organizer && <div className="row"><Link className="btn red" href="/campaigns/new">{t("Add a camp", "ক্যাম্প যোগ করুন")}</Link></div>}</PageTitle>
    <div className="wrap section stack">{!data ? <Loading error={error} /> : !data.length ? <Empty title={t("No camps planned right now", "এখন কোনো ক্যাম্প নেই")}><p>{t("Turn on camp news in Settings and we'll tell you about the next one.", "সেটিংসে ক্যাম্পের খবর চালু করুন, পরেরটি জানিয়ে দেব।")}</p></Empty>
      : <div className="two">{data.map((c) => <article className="panel stack tight" key={c.id}>{(c.can_manage || c.status !== "approved") && <div><Badge of={CAMPAIGN_STATUS} value={c.status} /></div>}<h2>{c.title}</h2><p>{time(c.starts_at)}<br />{c.venue}, {areaName(c.area)}</p><p className="muted">{t(`${Math.max(0, c.capacity - c.registered)} places left`, `${num(Math.max(0, c.capacity - c.registered))}টি জায়গা বাকি`)}</p><div><Link className="btn slim" href={`/campaigns/${c.id}`}>{t("See camp", "ক্যাম্প দেখুন")}</Link></div></article>)}</div>}
      <p className="note calm">{t("Do you run a blood donation group? ", "আপনি কি রক্তদান সংগঠন চালান? ")}<Link href="/contact">{t("Contact us to become an organizer", "আয়োজক হতে যোগাযোগ করুন")}</Link>.</p></div></>;
}
