"use client";
import { useLang } from "./providers";
import { PageTitle } from "./ui";

/** Simple text page. Sections are [English title, Bangla title, English text, Bangla text]. */
export default function Prose({ title, sections, art }) {
  const { t } = useLang();
  return <><PageTitle title={t(...title)} /><div className="wrap section join" style={{ alignItems: "flex-start" }}><div className="prose">{sections.map(([en, bn, textEn, textBn]) => <section key={en}><h2>{t(en, bn)}</h2><p>{t(textEn, textBn)}</p></section>)}</div>{art}</div></>;
}
