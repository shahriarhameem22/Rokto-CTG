"use client";
import Link from "next/link";
import { useLang, useLoad } from "./providers";
import { Badge, Empty, Loading } from "./ui";
import { REQUEST_STATUS, showGroup } from "@/lib/labels";

export default function MyRequests() {
  const { t, areaName, time, num } = useLang();
  const { data, error } = useLoad("/requests/mine", 30);
  if (!data) return <Loading error={error} />;
  if (!data.length) return <Empty title={t("You haven't made a request", "আপনি এখনও কোনো অনুরোধ করেননি")}><Link className="btn red" href="/requests/new">{t("Request blood", "রক্তের অনুরোধ করুন")}</Link></Empty>;
  return <ul className="list panel">{data.map((r) => <li key={r.id}><span className="avatar red">{showGroup(r.blood_group)}</span><div className="grow"><strong>{r.hospital}</strong><div className="muted">{areaName(r.area)}, {time(r.required_at)}</div><div className="muted small">{t(`${r.summary.notified} alerted, ${r.summary.interested} offered to help`, `${num(r.summary.notified)} জনকে জানানো হয়েছে, ${num(r.summary.interested)} জন রাজি`)}</div></div><Badge of={REQUEST_STATUS} value={r.status} /><Link className="btn plain slim" href={`/requests/${r.id}`}>{t("Track", "অগ্রগতি")}</Link></li>)}</ul>;
}
