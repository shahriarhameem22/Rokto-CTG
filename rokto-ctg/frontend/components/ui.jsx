"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { CircleAlert, Droplet, MapPin } from "lucide-react";
import { useLang } from "./providers";
import { GROUPS, showGroup } from "@/lib/labels";

export function PageTitle({ title, text, children }) {
  return (
    <div className="page-title"><div className="wrap">
      <h1>{title}</h1>{text && <p>{text}</p>}{children}
    </div></div>
  );
}

export function Badge({ of, value }) {
  const { pair } = useLang();
  const item = of[value];
  return item ? <span className={`badge ${item[2]}`}>{pair(item)}</span> : null;
}

export function ErrorBox({ error }) {
  const { t } = useLang();
  if (!error) return null;
  return <p className="error-box" role="alert"><CircleAlert size={20} aria-hidden="true" /><span>{t(error.en || error.message, error.bn || error.message)}</span></p>;
}

export function Field({ label, hint, error, children }) {
  const id = useId();
  const extra = { id, "aria-describedby": hint || error ? `${id}-note` : undefined, "aria-invalid": error ? true : undefined };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {typeof children === "function" ? children(extra) : null}
      {(error || hint) && <small id={`${id}-note`} className={error ? "bad" : ""}>{error || hint}</small>}
    </div>
  );
}

export function Check({ checked, onChange, children, ...rest }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} {...rest} /><span>{children}</span></label>;
}

export function AreaSelect({ value, onChange, any, ...rest }) {
  const { areas, areaName, t } = useLang();
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      <option value="">{any || t("Choose an area", "এলাকা বেছে নিন")}</option>
      {areas.map((a) => <option key={a.id} value={a.id}>{areaName(a)}</option>)}
    </select>
  );
}

export function GroupPicker({ value, onChange, label }) {
  return (
    <div className="groups" role="group" aria-label={label}>
      {GROUPS.map((g) => <button key={g} type="button" aria-pressed={g === value} onClick={() => onChange(g)}>{showGroup(g)}</button>)}
    </div>
  );
}

/** A button that waits for its action, blocks double taps and shows any error. */
export function Action({ onAct, className = "btn", confirm, children, ...rest }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const act = async () => {
    if (confirm && !window.confirm(confirm)) return;
    setBusy(true);
    setError(null);
    try { await onAct(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return <><button type="button" className={className} disabled={busy} onClick={act} {...rest}>{children}</button><ErrorBox error={error} /></>;
}

/** Form wrapper with one submit state and server errors per field. */
export function useForm(send) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try { await send(e); } catch (err) { setError(err); } finally { setBusy(false); }
  };
  return { busy, error, fields: error?.fields || {}, onSubmit };
}

export function Loading({ error }) {
  const { t } = useLang();
  return error ? <ErrorBox error={error} /> : <p className="loading" role="status">{t("Loading…", "লোড হচ্ছে…")}</p>;
}

export function Empty({ title, children }) {
  return <div className="empty"><Droplet size={30} aria-hidden="true" /><h3>{title}</h3>{children}</div>;
}

export function RequestCard({ r }) {
  const { t, areaName, time, num } = useLang();
  const urgent = r.urgency === "urgent";
  return (
    <article className={`request ${urgent ? "urgent" : ""}`}>
      <div className="request-top"><span className="big-group">{showGroup(r.blood_group)}</span><span>{urgent ? t("Urgent", "জরুরি") : t("Active", "চালু")}</span></div>
      <h3><MapPin size={22} aria-hidden="true" /> {areaName(r.area)}</h3>
      <p>{t(`${r.quantity} ${r.quantity === 1 ? "bag" : "bags"} needed`, `${num(r.quantity)} ব্যাগ প্রয়োজন`)}<br />{t("By", "সময়:")} {time(r.required_at)}</p>
      <Link className="btn" href={`/requests/${r.id}`}>{t("See request", "অনুরোধ দেখুন")}</Link>
    </article>
  );
}
