"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { tipOfTheMoment } from "@/lib/edu-values.mjs";
import { useAppInstall } from "./AppInstall";
import "./title-screen.css";

const ART = "/assets/ride-hd";

// Full-screen main menu in the style of a console/mobile game title screen.
export default function TitleScreen({ party, stats, items, onClose }) {
  const enabled = items.filter((item) => !item.disabled);
  const [focus, setFocus] = useState(0);
  const [tipSeed, setTipSeed] = useState(0);
  const buttons = useRef([]);
  const app = useAppInstall();
  const [installHelp, setInstallHelp] = useState(false);
  const showInstall = !app.installed && (app.canPrompt || app.mobile);
  async function installApp() {
    if ((await app.install()) === "manual") setInstallHelp(true);
  }
  const riders = party?.length === 2 ? party : ["bapak", "ibu"];
  const tip = useMemo(() => tipOfTheMoment(tipSeed * 9000), [tipSeed]);

  useEffect(() => {
    const timer = setInterval(() => setTipSeed((s) => s + 1), 7000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    function key(event) {
      if (event.target?.tagName === "INPUT" || event.target?.tagName === "TEXTAREA") return;
      if (event.key === "ArrowDown" || event.key === "s") { event.preventDefault(); setFocus((f) => (f + 1) % enabled.length); }
      else if (event.key === "ArrowUp" || event.key === "w") { event.preventDefault(); setFocus((f) => (f - 1 + enabled.length) % enabled.length); }
      else if (event.key === "Escape" && onClose) onClose();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [enabled.length, onClose]);

  // Items unlock once saved progress has loaded: start again from the first one.
  const [unlocked, setUnlocked] = useState(enabled.length);
  if (unlocked !== enabled.length) { setUnlocked(enabled.length); setFocus(0); }
  useEffect(() => { buttons.current[focus]?.focus({ preventScroll: true }); }, [focus, enabled.length]);

  return (
    <div className="title-screen" role="dialog" aria-modal="true" aria-label="Menu utama Ziarah Walisongo">
      <div className="ts-sky" aria-hidden="true">
        <div className="ts-sun" />
        <div className="ts-cloud c1" /><div className="ts-cloud c2" /><div className="ts-cloud c3" />
      </div>
      <svg className="ts-skyline" viewBox="0 0 1600 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 300 L120 210 L230 260 L360 150 L470 240 L560 200 L700 280 L800 230 L940 170 L1060 250 L1200 190 L1330 260 L1460 200 L1600 260 L1600 420 L0 420Z" fill="#7fa38a" opacity=".55" />
        <g fill="#2c4a3b">
          {/* Masjid with three-tier tajug roof and minaret */}
          <rect x="980" y="250" width="240" height="120" />
          <polygon points="955,252 1245,252 1180,205 1020,205" /><rect x="1030" y="196" width="140" height="10" />
          <polygon points="1040,198 1160,198 1125,160 1075,160" /><rect x="1080" y="153" width="40" height="8" />
          <polygon points="1083,156 1117,156 1100,118" /><rect x="1097" y="96" width="6" height="24" /><circle cx="1100" cy="94" r="6" />
          <rect x="1255" y="160" width="34" height="210" /><rect x="1248" y="210" width="48" height="10" /><path d="M1252 162 Q1272 120 1292 162Z" />
          {/* Kampung houses and shops */}
          <rect x="180" y="300" width="120" height="70" /><polygon points="170,302 310,302 240,262" />
          <rect x="330" y="285" width="150" height="85" /><polygon points="320,287 490,287 405,245" />
          <rect x="520" y="295" width="110" height="75" /><polygon points="510,297 640,297 575,262" />
          <rect x="1350" y="290" width="160" height="80" /><polygon points="1340,292 1520,292 1430,252" />
          {/* Coconut trees */}
          <path d="M90 370 Q96 300 84 240" stroke="#2c4a3b" strokeWidth="7" fill="none" />
          <path d="M84 242 q-40 -6 -62 18 M84 242 q40 -10 64 12 M84 242 q-14 -30 -46 -34 M84 242 q20 -30 50 -30 M84 242 q2 -26 -4 -44" stroke="#2c4a3b" strokeWidth="8" fill="none" strokeLinecap="round" />
          <path d="M1560 370 Q1552 310 1568 250" stroke="#2c4a3b" strokeWidth="7" fill="none" />
          <path d="M1568 252 q-40 -6 -62 18 M1568 252 q40 -10 64 12 M1568 252 q-14 -30 -46 -34 M1568 252 q20 -30 50 -30" stroke="#2c4a3b" strokeWidth="8" fill="none" strokeLinecap="round" />
          {/* Electricity poles and sagging cables */}
          <rect x="690" y="190" width="7" height="180" /><rect x="672" y="196" width="44" height="5" />
          <rect x="890" y="200" width="7" height="170" /><rect x="872" y="206" width="44" height="5" />
        </g>
        <path d="M0 210 Q345 250 693 198 Q795 228 893 205 Q1250 250 1600 214" stroke="#1d2c25" strokeWidth="2" fill="none" />
        <path d="M0 222 Q345 270 693 212 Q795 246 893 220 Q1250 266 1600 230" stroke="#1d2c25" strokeWidth="2" fill="none" />
        <rect x="0" y="368" width="1600" height="52" fill="#3c4a4f" />
      </svg>
      <div className="ts-road" aria-hidden="true"><div className="ts-dashes" /></div>
      <div className="ts-ride" aria-hidden="true">
        <img className="ts-vespa" src={`${ART}/vespa/right.png`} alt="" />
        <img className="ts-rider back-seat" src={`${ART}/characters/${riders[1]}/right.png`} alt="" />
        <img className="ts-rider front-seat" src={`${ART}/characters/${riders[0]}/right.png`} alt="" />
        <span className="ts-dust" />
      </div>

      <header className="ts-logo">
        <span className="ts-kicker">Simulator Perjalanan Vespa</span>
        <h1>Ziarah</h1>
        <strong>WALISONGO</strong>
        <span className="ts-tagline">Menyusuri jejak sembilan wali di tanah Jawa</span>
      </header>

      <div className="ts-stats" aria-label="Progres permainan">
        {stats.map((s) => (
          <div key={s.label}><small>{s.label}</small><b>{s.value}</b></div>
        ))}
      </div>

      <nav className="ts-menu" aria-label="Menu utama">
        {enabled.map((item, i) => (
          <button key={item.label} ref={(el) => (buttons.current[i] = el)} type="button"
            className={"ts-button" + (item.primary ? " primary" : "") + (focus === i ? " focused" : "")}
            onMouseEnter={() => setFocus(i)} onFocus={() => setFocus(i)} onClick={item.onSelect}>
            <span className="ts-button-icon" aria-hidden="true">{item.icon}</span>
            <span><b>{item.label}</b>{item.hint && <small>{item.hint}</small>}</span>
          </button>
        ))}
      </nav>

      <aside className="ts-tip" aria-live="polite">
        <span>Tahukah kamu? · {tip.kind}</span>
        <p>{tip.text}</p>
      </aside>
      {showInstall && (
        <button type="button" className="ts-install" onClick={installApp}>
          <span aria-hidden="true">📲</span> Pasang aplikasi
        </button>
      )}
      {installHelp && (
        <div className="ts-install-help" role="dialog" aria-modal="true" aria-label="Cara memasang aplikasi">
          <div>
            <h2>Pasang di HP</h2>
            {app.ios ? (
              <ol>
                <li>Buka game ini di <b>Safari</b>.</li>
                <li>Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas).</li>
                <li>Pilih <b>Tambah ke Layar Utama</b>, lalu <b>Tambah</b>.</li>
              </ol>
            ) : (
              <ol>
                <li>Buka game ini di <b>Chrome</b>.</li>
                <li>Ketuk menu <b>⋮</b> di pojok kanan atas.</li>
                <li>Pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.</li>
              </ol>
            )}
            <p>Ikon Ziarah Walisongo akan muncul di layar utama dan game terbuka layar penuh seperti aplikasi biasa.</p>
            <button type="button" className="ts-button primary" onClick={() => setInstallHelp(false)}><span><b>Mengerti</b></span></button>
          </div>
        </div>
      )}
      <footer className="ts-footer">Peta © OpenStreetMap contributors · ↑↓ pilih · Enter mulai</footer>
    </div>
  );
}
