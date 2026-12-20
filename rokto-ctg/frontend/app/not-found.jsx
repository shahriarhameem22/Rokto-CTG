"use client";
import Link from "next/link";
import { useLang } from "@/components/providers";
import { Empty } from "@/components/ui";
export default function NotFound() {
  const { t } = useLang();
  return <div className="wrap section"><Empty title={t("We couldn't find that page", "পেজটি পাওয়া যায়নি")}><Link className="btn" href="/">{t("Go to the home page", "হোম পেজে যান")}</Link></Empty></div>;
}
