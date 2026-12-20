"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, useLang, useLoad } from "@/components/providers";
import { AreaSelect, Empty, GroupPicker, Loading, RequestCard } from "@/components/ui";
import { ArtConnect, ArtMatch, ArtPrivacy, ArtRegister, ArtVerify, HeroDrop } from "@/components/art";
import { showGroup } from "@/lib/labels";

export default function Home() {
  const { t, num, lang } = useLang();
  const { user } = useAuth();
  const router = useRouter();
  const [group, setGroup] = useState("B+");
  const [area, setArea] = useState("");
  const stats = useLoad("/stats").data;
  const requests = useLoad("/requests", 60);
  const search = (e) => {
    e.preventDefault();
    router.push(`/donors?${new URLSearchParams({ group, area })}`);
  };
  const donorLink = user ? "/dashboard" : "/register";
  const figures = stats && [
    [stats.verified_donors, t(stats.verified_donors === 1 ? "verified donor" : "verified donors", "যাচাইকৃত রক্তদাতা")],
    [stats.active_requests, t(stats.active_requests === 1 ? "active request" : "active requests", "চালু অনুরোধ")],
    [stats.successful_connections, t(stats.successful_connections === 1 ? "successful connection" : "successful connections", "সফল সংযোগ")],
  ];
  const steps = [
    [ArtRegister, t("Register", "নিবন্ধন"), t("Share your blood group and neighbourhood.", "রক্তের গ্রুপ ও এলাকা জানান।")],
    [ArtVerify, t("Get verified", "যাচাই"), t("Our team checks your documents in private.", "আমাদের দল গোপনীয়ভাবে কাগজপত্র যাচাই করে।")],
    [ArtMatch, t("Match", "মিল খোঁজা"), t("We alert suitable donors nearby.", "কাছের উপযুক্ত রক্তদাতাদের জানানো হয়।")],
    [ArtConnect, t("Connect", "সংযোগ"), t("A donor agrees, and you can call each other.", "রক্তদাতা রাজি হলে আপনারা ফোনে কথা বলতে পারেন।")],
  ];
  return <>
    <section className="hero"><div className="wrap">
      <div className="copy">
        <h1>{t("Every drop can save a life.", "প্রতিটি ফোঁটা বাঁচাতে পারে একটি জীবন।")}</h1>
        <p>{t("Find verified blood donors near you, anywhere in Chattogram.", "চট্টগ্রামের যেকোনো জায়গায়, আপনার কাছের যাচাইকৃত রক্তদাতা খুঁজুন।")}</p>
        <div className="row"><Link className="btn red big" href="/requests/new">{t("Request blood", "রক্তের অনুরোধ করুন")}</Link><Link className="btn white big" href={donorLink}>{t("Become a donor", "রক্তদাতা হোন")}</Link></div>
      </div>
      <div className="visual"><HeroDrop group={showGroup(group)} /></div>
    </div></section>
    <section className="wrap finder" aria-label={t("Find donors", "রক্তদাতা খুঁজুন")}>
      <form onSubmit={search}>
        <GroupPicker value={group} onChange={setGroup} label={t("Blood group", "রক্তের গ্রুপ")} />
        <AreaSelect value={area} onChange={setArea} required aria-label={t("Area", "এলাকা")} />
        <button className="btn">{t("Search donors", "রক্তদাতা খুঁজুন")}</button>
      </form>
      {figures?.some(([n]) => n > 0) && <div className="figures">{figures.map(([n, text]) => <span key={text}><b>{num(n)}</b>{text}</span>)}</div>}
    </section>
    <section className="wrap section stack">
      <div className="row spread"><h2>{t("People who need blood now", "এখন যাদের রক্ত প্রয়োজন")}</h2>{requests.data?.length > 3 && <Link href="/requests">{t("See all requests", "সব অনুরোধ দেখুন")}</Link>}</div>
      {!requests.data ? <Loading error={requests.error} /> : requests.data.length ? <div className="grid">{requests.data.slice(0, 3).map((r) => <RequestCard key={r.id} r={r} />)}</div>
        : <Empty title={t("No open requests right now", "এখন কোনো চালু অনুরোধ নেই")}><p>{t("New requests appear here after our team checks them.", "আমাদের দল যাচাই করার পর নতুন অনুরোধ এখানে দেখা যাবে।")}</p></Empty>}
    </section>
    <section className="band"><div className="wrap section stack" style={{ gap: 32 }}>
      <h2>{t("How Rokto CTG works", "রক্ত CTG কীভাবে কাজ করে")}</h2>
      <ol className="steps">{steps.map(([Art, title, text]) => <li key={title}><Art /><h3>{title}</h3><p>{text}</p></li>)}</ol>
    </div></section>
    <section className="wrap section join">
      <ArtPrivacy />
      <div className="stack"><h2>{t("Your details stay private", "আপনার তথ্য গোপন থাকে")}</h2>
        <p>{t("Your phone number is never public. A requester sees it only after you agree to help, and only while the request is open. You can pause alerts whenever you like.", "আপনার ফোন নম্বর কখনও সবাইকে দেখানো হয় না। আপনি সাহায্য করতে রাজি হলে শুধু অনুরোধকারী, শুধু অনুরোধ চালু থাকা পর্যন্ত তা দেখতে পান। যখন খুশি অ্যালার্ট বন্ধ রাখতে পারেন।")}</p>
        <div className="row"><Link className="btn" href={donorLink}>{t("Become a donor", "রক্তদাতা হোন")}</Link><Link className="btn plain" href="/safety">{t("Read about safety", "নিরাপত্তা সম্পর্কে পড়ুন")}</Link></div></div>
    </section>
  </>;
}
