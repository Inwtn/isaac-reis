"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { Locale } from "@/content/locales";
import type { AnalyticsSummary } from "@/src/lib/analytics-types";
import styles from "./analytics-gate.module.css";

const copy = {
  pt: {
    trigger: "Abrir estatísticas: clique três vezes", eyebrow: "ACESSO PRIVADO", title: "Estatísticas do site",
    password: "Senha", enter: "Entrar", close: "Fechar", logout: "Sair", loading: "Carregando...",
    invalid: "Senha incorreta. Tente novamente.", limited: "Muitas tentativas. Aguarde 15 minutos.",
    unavailable: "Estatísticas indisponíveis. Verifique a configuração do servidor.",
    visits: "Visitas", views: "Visualizações", recent: "Últimos 7 dias", pages: "Páginas vistas",
    countries: "Visualizações por país", cities: "Visualizações por cidade", sources: "Origem das visitas", empty: "Ainda sem dados.", direct: "Acesso direto",
    locationNote: "Localização aproximada, identificada pelo país e pela cidade da conexão.",
  },
  en: {
    trigger: "Open analytics: click three times", eyebrow: "PRIVATE ACCESS", title: "Site analytics",
    password: "Password", enter: "Enter", close: "Close", logout: "Log out", loading: "Loading...",
    invalid: "Wrong password. Try again.", limited: "Too many attempts. Wait 15 minutes.",
    unavailable: "Analytics are unavailable. Check the server configuration.",
    visits: "Visits", views: "Page views", recent: "Last 7 days", pages: "Pages viewed",
    countries: "Views by country", cities: "Views by city", sources: "Visit sources", empty: "No data yet.", direct: "Direct visit",
    locationNote: "Approximate location based on the country and city of the connection.",
  },
} as const;

function Counts({ title, rows, empty }: { title: string; rows: { name: string; count: number }[]; empty: string }) {
  return <section className={styles.list}>
    <h3>{title}</h3>
    {rows.length ? <ol>{rows.map(row => <li key={row.name}><span title={row.name}>{row.name}</span><strong>{row.count.toLocaleString()}</strong></li>)}</ol> : <p>{empty}</p>}
  </section>;
}

export function AnalyticsGate({ locale, symbol = "." }: { locale: Locale; symbol?: "." | "?" }) {
  const t = copy[locale];
  const clicks = useRef({ count: 0, at: 0 });
  const passwordRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"loading" | "login" | "dashboard">("loading");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [busy, setBusy] = useState(false);

  async function loadSummary() {
    try {
      const response = await fetch("/api/analytics/summary", { cache: "no-store" });
      if (response.status === 401) { setMode("login"); return; }
      if (!response.ok) throw new Error("unavailable");
      setSummary(await response.json() as AnalyticsSummary);
      setMode("dashboard");
    } catch { setError(t.unavailable); setMode("login"); }
  }

  function activate() {
    const now = Date.now();
    clicks.current.count = now - clicks.current.at < 1100 ? clicks.current.count + 1 : 1;
    clicks.current.at = now;
    if (clicks.current.count < 3) return;
    clicks.current.count = 0;
    setError(""); setPassword(""); setMode("loading"); setOpen(true);
    void loadSummary();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/analytics/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        setError(response.status === 429 ? t.limited : response.status === 503 ? t.unavailable : t.invalid);
        return;
      }
      setPassword("");
      setMode("loading");
      await loadSummary();
    } catch { setError(t.unavailable); }
    finally { setBusy(false); }
  }

  async function logout() {
    await fetch("/api/analytics/logout", { method: "POST" }).catch(() => {});
    setSummary(null); setMode("login"); setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);
  useEffect(() => { if (open && mode === "login") passwordRef.current?.focus(); }, [open, mode]);

  const displayCountry = (value: string) => {
    if (!/^[A-Z]{2}$/.test(value)) return value;
    try { return new Intl.DisplayNames([locale === "pt" ? "pt-BR" : "en"], { type: "region" }).of(value) || value; }
    catch { return value; }
  };

  return <>
    <button type="button" className={styles.dot} aria-label={t.trigger} onClick={activate}>{symbol}</button>
    {open && typeof document !== "undefined" && createPortal(<div className={styles.backdrop} onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="analytics-title" onKeyDown={event => {
        if (event.key !== "Tab") return;
        const controls = [...event.currentTarget.querySelectorAll<HTMLButtonElement | HTMLInputElement>("button:not(:disabled), input")];
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }}>
        <header className={styles.header}><span>{t.eyebrow}</span><button ref={closeRef} type="button" aria-label={t.close} onClick={() => setOpen(false)}>×</button></header>
        <h2 id="analytics-title">{t.title}<span>.</span></h2>
        {mode === "loading" && <p role="status">{t.loading}</p>}
        {mode === "login" && <form className={styles.login} onSubmit={submit}>
          <label htmlFor="analytics-password">{t.password}</label>
          <input ref={passwordRef} id="analytics-password" type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required />
          {error && <p role="alert" className={styles.error}>{error}</p>}
          <button type="submit" disabled={busy}>{busy ? t.loading : t.enter} ↗</button>
        </form>}
        {mode === "dashboard" && summary && <div className={styles.dashboard}>
          <div className={styles.totals}><div><span>{t.visits}</span><strong>{summary.visits.toLocaleString()}</strong></div><div><span>{t.views}</span><strong>{summary.views.toLocaleString()}</strong></div></div>
          <section className={styles.chart}><h3>{t.recent}</h3><div className={styles.bars}>{summary.days.map(day => <div key={day.date} className={styles.barGroup} title={`${day.date}: ${day.views} ${t.views.toLowerCase()}, ${day.visits} ${t.visits.toLowerCase()}`}><span style={{ height: day.views ? `${Math.max(4, 100 * day.views / Math.max(1, ...summary.days.map(item => item.views)))}%` : "0%" }} /><small>{day.date.slice(5)}</small></div>)}</div></section>
          <div className={styles.lists}>
            <Counts title={t.pages} rows={summary.pages} empty={t.empty} />
            <Counts title={t.countries} rows={summary.countries.map(row => ({ ...row, name: displayCountry(row.name) }))} empty={t.empty} />
            <Counts title={t.cities} rows={summary.cities} empty={t.empty} />
            <Counts title={t.sources} rows={summary.sources.map(row => ({ ...row, name: row.name === "direct" ? t.direct : row.name }))} empty={t.empty} />
          </div>
          <p className={styles.note}>{t.locationNote}</p>
          <button type="button" className={styles.logout} onClick={() => void logout()}>{t.logout} ↗</button>
        </div>}
      </section>
    </div>, document.body)}
  </>;
}
