"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MapPin, ShieldCheck } from "lucide-react";
import { useLang, useLoad } from "@/components/providers";
import { AreaSelect, Empty, GroupPicker, Loading, PageTitle } from "@/components/ui";
import AreaMap from "@/components/map";
import { GROUPS, showGroup } from "@/lib/labels";

function Finder() {
  const { t, areaName, num } = useLang();
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("group");
  const group = GROUPS.includes(asked) ? asked : "B+";
  const area = params.get("area") || "";
  const km = params.get("km") || "5";
  const go = (change) => router.replace(`/donors?${new URLSearchParams({ group, area, km, ...change })}`, { scroll: false });
  const { data, error } = useLoad(area ? `/donors?${new URLSearchParams({ blood_group: group, area_id: area, radius_km: km })}` : null);

  const places = {};
  for (const d of data?.donors || []) (places[d.area.id] ||= { ...d.area, n: 0 }).n++;
  const points = Object.values(places).map((p) => ({ lat: p.lat, lng: p.lng, text: num(p.n), title: `${areaName(p)}: ${num(p.n)} ${t("listed donors", "জন রক্তদাতা")}` }));
  return <>
    <PageTitle title={t("Find donors", "রক্তদাতা খুঁজুন")} text={t("Search verified donors who are available now. To reach them, send a blood request and we'll alert them for you.", "এখন প্রস্তুত আছেন এমন যাচাইকৃত রক্তদাতা খুঁজুন। যোগাযোগ করতে রক্তের অনুরোধ করুন, আমরা তাঁদের জানাব।")} />
    <div className="wrap section stack">
      <div className="panel stack">
        <GroupPicker value={group} onChange={(g) => go({ group: g })} label={t("Blood group", "রক্তের গ্রুপ")} />
        <div className="two">
          <div className="field"><label htmlFor="area">{t("Area", "এলাকা")}</label><AreaSelect id="area" value={area} onChange={(v) => go({ area: v })} /></div>
          <div className="field"><label htmlFor="km">{t("Distance", "দূরত্ব")}</label><select id="km" value={km} onChange={(e) => go({ km: e.target.value })}>{[3, 5, 10, 20, 40].map((n) => <option key={n} value={n}>{t(`Within ${n} km`, `${num(n)} কিমির মধ্যে`)}</option>)}</select></div>
        </div>
      </div>
      {!area ? <Empty title={t("Choose an area to start", "শুরু করতে এলাকা বেছে নিন")} /> : !data ? <Loading error={error} /> : <>
        <div className="row spread" aria-live="polite">
          <h2>{data.total ? t(`${data.total} ${showGroup(group)} ${data.total === 1 ? "donor" : "donors"} available`, `${num(data.total)} জন ${showGroup(group)} রক্তদাতা প্রস্তুত`) : t(`No ${showGroup(group)} donors found here yet`, `এখানে এখনও ${showGroup(group)} রক্তদাতা পাওয়া যায়নি`)}</h2>
          <Link className="btn red" href={`/requests/new?${new URLSearchParams({ group, area })}`}>{t("Request blood", "রক্তের অনুরোধ করুন")}</Link>
        </div>
        {!data.total && <p className="muted">{t("Try a wider distance. You can still send a request, and we'll keep looking as new donors join.", "দূরত্ব বাড়িয়ে দেখুন। অনুরোধও করতে পারেন, নতুন রক্তদাতা যোগ দিলে আমরা খুঁজতে থাকব।")}</p>}
        {data.donors.length > 0 && <AreaMap points={points} label={t("Map of donor neighbourhoods", "রক্তদাতাদের এলাকার মানচিত্র")} />}
        {data.donors.length > 0 && <ul className="list panel">{data.donors.map((d, i) => <li key={i}>
          <span className="avatar red" aria-hidden="true">{showGroup(d.blood_group)}</span>
          <div className="grow"><strong>{d.name}</strong><div className="muted row" style={{ gap: 5 }}><MapPin size={18} aria-hidden="true" />{areaName(d.area)}, {d.distance_km ? t(`about ${d.distance_km} km away`, `প্রায় ${num(d.distance_km)} কিমি দূরে`) : t("same neighbourhood", "একই এলাকা")}</div></div>
          <span className="badge green"><ShieldCheck size={18} aria-hidden="true" />{t("Verified", "যাচাইকৃত")}</span></li>)}</ul>}
        {data.total > data.donors.length && <p className="muted">{t("Some donors prefer not to be listed. They still get alerts for approved requests.", "কিছু রক্তদাতা তালিকায় থাকতে চান না। অনুমোদিত অনুরোধের অ্যালার্ট তাঁরাও পান।")}</p>}
      </>}
    </div>
  </>;
}
export default function Page() { return <Suspense><Finder /></Suspense>; }
