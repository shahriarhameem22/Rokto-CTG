import { cookies } from "next/headers";
import "@fontsource-variable/anek-bangla";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Footer, Header } from "@/components/chrome";

export const metadata = {
  title: { default: "Rokto CTG | Find blood in Chattogram", template: "%s | Rokto CTG" },
  description: "Rokto CTG connects verified blood donors with people who need blood across Chattogram.",
  manifest: "/manifest.webmanifest",
};
export const viewport = { themeColor: "#171B25" };

export default async function Layout({ children }) {
  const lang = (await cookies()).get("lang")?.value === "bn" ? "bn" : "en";
  return (
    <html lang={lang}>
      <body>
        <a className="skip" href="#main">{lang === "bn" ? "মূল অংশে যান" : "Skip to content"}</a>
        <Providers initialLang={lang}><Header /><main id="main">{children}</main><Footer /></Providers>
      </body>
    </html>
  );
}
