"use client";
import { Phone } from "lucide-react";
import { useLang, useLoad } from "@/components/providers";
import { Empty, Loading, PageTitle } from "@/components/ui";

export default function Hospitals() {
  const { t, areaName } = useLang();
  const { data, error } = useLoad("/hospitals");
  return <><PageTitle title={t("Hospitals and blood banks", "হাসপাতাল ও ব্লাড ব্যাংক")} text={t("Contact details here were confirmed by our team.", "এখানকার যোগাযোগের তথ্য আমাদের দল নিশ্চিত করেছে।")} /><div className="wrap section">
    {!data ? <Loading error={error} /> : !data.length ? <Empty title={t("We're still confirming contact details", "আমরা এখনও যোগাযোগের তথ্য নিশ্চিত করছি")}><p>{t("In an emergency, go to or call your nearest hospital directly, or call 999.", "জরুরি হলে সরাসরি নিকটস্থ হাসপাতালে যান বা ফোন করুন, অথবা ৯৯৯ নম্বরে কল করুন।")}</p></Empty>
      : <div className="two">{data.map((h) => <article className="panel stack tight" key={h.id}><div><span className="badge">{h.kind === "blood_bank" ? t("Blood bank", "ব্লাড ব্যাংক") : t("Hospital", "হাসপাতাল")}</span></div><h3>{t(h.name, h.name_bn || h.name)}</h3><p>{h.address}<br />{areaName(h.area)}</p><div><a className="btn slim" href={`tel:${h.phone.replace(/[^\d+]/g, "")}`}><Phone size={18} aria-hidden="true" />{h.phone}</a></div></article>)}</div>}
  </div></>;
}
