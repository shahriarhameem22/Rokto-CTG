"use client";
import { useState } from "react";
import Link from "next/link";
import { useAuth, useLang, useLoad } from "@/components/providers";
import { AreaSelect, Empty, Loading, PageTitle, RequestCard } from "@/components/ui";
import MyRequests from "@/components/my-requests";
import AreaMap from "@/components/map";
import { GROUPS, showGroup } from "@/lib/labels";

export default function Requests() {
  const { t, areaName } = useLang();
  const { user } = useAuth();
  const [mine, setMine] = useState(false);
  const [group, setGroup] = useState("");
  const [area, setArea] = useState("");
  const query = new URLSearchParams({ ...(group && { blood_group: group }), ...(area && { area_id: area }) });
  const { data, error } = useLoad(`/requests?${query}`, 45);
  const points = (data || []).map((r, i) => ({ lat: r.area.lat + ((i % 3) - 1) * 0.0025, lng: r.area.lng + ((i % 5) - 2) * 0.0025, text: showGroup(r.blood_group), urgent: r.urgency === "urgent", title: `${showGroup(r.blood_group)}, ${areaName(r.area)}`, href: `/requests/${r.id}`, linkText: t("See request", "অনুরোধ দেখুন") }));
  return <>
    <PageTitle title={t("Blood requests", "রক্তের অনুরোধ")} text={t("Every request here was checked by our team first.", "এখানকার প্রতিটি অনুরোধ আগে আমাদের দল যাচাই করেছে।")}><div className="row"><Link className="btn red" href="/requests/new">{t("Request blood", "রক্তের অনুরোধ করুন")}</Link></div></PageTitle>
    <div className="wrap section stack">
      {user && <div className="choice" role="group"><button aria-pressed={!mine} onClick={() => setMine(false)}>{t("Open requests", "চালু অনুরোধ")}</button><button aria-pressed={mine} onClick={() => setMine(true)}>{t("My requests", "আমার অনুরোধ")}</button></div>}
      {mine ? <MyRequests /> : <>
        <div className="two">
          <select aria-label={t("Blood group", "রক্তের গ্রুপ")} value={group} onChange={(e) => setGroup(e.target.value)}><option value="">{t("All blood groups", "সব গ্রুপ")}</option>{GROUPS.map((g) => <option key={g} value={g}>{showGroup(g)}</option>)}</select>
          <AreaSelect aria-label={t("Area", "এলাকা")} any={t("All areas", "সব এলাকা")} value={area} onChange={setArea} />
        </div>
        {!data ? <Loading error={error} /> : !data.length ? <Empty title={t("No open requests here", "এখানে কোনো চালু অনুরোধ নেই")} /> : <>
          <AreaMap points={points} label={t("Map of open requests", "চালু অনুরোধের মানচিত্র")} />
          <div className="grid">{data.map((r) => <RequestCard key={r.id} r={r} />)}</div></>}
      </>}
    </div></>;
}
