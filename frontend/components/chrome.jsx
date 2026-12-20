"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Menu, X } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth, useLang } from "./providers";
import { ChatIcon, Logo } from "./art";

export function Header() {
  const { t, lang, setLang } = useLang();
  const { user, setUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const path = usePathname();
  const router = useRouter();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!user) return setUnread(0);
    const check = () => document.visibilityState === "visible" && api("/me/notifications/unread").then((r) => setUnread(r.count)).catch(() => {});
    check();
    const timer = setInterval(check, 30000);
    return () => clearInterval(timer);
  }, [user, path]);

  const logout = async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    router.push("/");
  };
  const staff = user && ["admin", "verifier"].includes(user.role);
  const links = [
    ["/donors", t("Find donors", "রক্তদাতা খুঁজুন")], ["/requests", t("Requests", "অনুরোধ")],
    ["/campaigns", t("Campaigns", "ক্যাম্পেইন")], ["/hospitals", t("Hospitals", "হাসপাতাল")],
    ...(staff ? [["/admin", t("Admin", "অ্যাডমিন")]] : []),
  ];
  return (
    <header className="site-header"><div className="wrap">
      <Link href="/" className="logo"><Logo /> {t("Rokto CTG", "রক্ত CTG")}</Link>
      <button className="icon-btn menu-btn" aria-expanded={open} aria-controls="menu" aria-label={t("Menu", "মেনু")} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      <nav id="menu" className={open ? "open" : ""} aria-label={t("Main", "প্রধান")}>
        {links.map(([href, text]) => <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>{text}</Link>)}
        <button className="text-btn" lang={lang === "bn" ? "en" : "bn"} onClick={() => setLang(lang === "bn" ? "en" : "bn")}>{lang === "bn" ? "English" : "বাংলা"}</button>
        {user ? <>
          <Link href="/dashboard" aria-current={path === "/dashboard" ? "page" : undefined}>{t("Dashboard", "ড্যাশবোর্ড")}</Link>
          <button className="text-btn" onClick={logout}>{t("Log out", "লগ আউট")}</button>
        </> : user === null && <Link href="/login" className="btn outline-light">{t("Log in", "লগ ইন")}</Link>}
      </nav>
      {user && <Link href="/notifications" className="icon-btn bell" aria-label={t(`Notifications, ${unread} unread`, `নোটিফিকেশন, ${unread}টি নতুন`)}><Bell />{unread > 0 && <span>{unread > 9 ? "9+" : unread}</span>}</Link>}
    </div></header>
  );
}

export function Footer() {
  const { t } = useLang();
  const path = usePathname();
  return <>
    {path !== "/assistant" && <Link href="/assistant" className={`chat-btn ${path === "/" ? "" : "quiet"}`} aria-label={t("Ask the assistant", "সহকারীকে জিজ্ঞেস করুন")}><ChatIcon /></Link>}
    <footer className="site-footer"><div className="wrap">
      <div><strong>{t("Find blood. Find hope.", "রক্ত খুঁজুন। আশা খুঁজুন।")}</strong><p>{t("Rokto CTG connects people and does not replace a hospital. Medical staff decide who can donate and test all blood before use.", "রক্ত CTG মানুষকে যুক্ত করে, এটি হাসপাতালের বিকল্প নয়। কে রক্ত দিতে পারবেন তা চিকিৎসাকর্মীরা ঠিক করেন এবং ব্যবহারের আগে সব রক্ত পরীক্ষা করেন।")}</p></div>
      <nav aria-label={t("Footer", "ফুটার")}>
        <Link href="/about">{t("About", "আমাদের সম্পর্কে")}</Link><Link href="/assistant">{t("Assistant", "সহকারী")}</Link><Link href="/safety">{t("Safety", "নিরাপত্তা")}</Link><Link href="/contact">{t("Contact", "যোগাযোগ")}</Link><Link href="/privacy">{t("Privacy", "গোপনীয়তা")}</Link><Link href="/terms">{t("Terms", "শর্তাবলি")}</Link>
      </nav>
    </div></footer>
  </>;
}
