# 🫧 FocusPulse

**Calm Coding & Strain-Aware Break Guard — Powered by Presage SmartSpectra SDK**

> Built for the **DEV.to [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09) (`#presagechallenge`)** — Prize Category: **Best Accessibility or Wellbeing Use**.

FocusPulse is an opt-in, privacy-first desktop wellbeing companion built with **Electron + Node.js 22 + `@smartspectra/node-sdk@3.5.0`**. It responds in real time to contactless signals from a standard webcam (**breathing rate**, **pulse**, and **HRV/RMSSD** when available) to help developers, students, and knowledge workers notice rising tension relative to their **own** session baseline and reset with a calm, bio-responsive breathing pacer.

---

## 🛡️ Non-Medical & Privacy-First Guarantee

- **Not a medical device:** FocusPulse provides everyday focus comfort, breathing pacing, and wellbeing awareness only — zero diagnosis, treatment, or clinical decision-making.
- **Explicit Consent Gate:** The camera **never** turns on at launch. Users must accept the camera consent & data handling card before starting.
- **Zero Video Retention:** Video frames are processed locally on-device and never recorded, saved to disk, or uploaded.
- **No Third-Party AI / LLM Calls:** Neither video frames nor physiological metrics are sent to any external AI/LLM service.
- **Telemetry Off by Default:** Overrides SmartSpectra's upstream default by setting `enableTelemetry: false`, with an explicit opt-in toggle on the consent screen.
- **One-Click Kill Switch:** Press **`Esc`** or click **Stop & Clear** anytime to halt camera capture and wipe all in-memory metrics instantly.

Full disclosure: [docs/CONSENT_AND_PRIVACY.md](./docs/CONSENT_AND_PRIVACY.md).

---

## 🧭 Architecture (Hardened Electron IPC)

```text
┌────────────────────────────────────────────────────────────────────┐
│ Electron Main Process (isolated — holds PRESAGE_API_KEY from .env) │
│   SpectraService (@smartspectra/node-sdk 3.5.0)                    │
│     • useCamera(byId)  • enableTelemetry: false (default)          │
│     • metrics -> BaselineEngine (30s personal calibration & drift) │
│     • videoOutput -> throttled ~10fps (dropped if Privacy View ON) │
└───────────────────────────────┬────────────────────────────────────┘
                                │ contextBridge (preload.cjs)
                                │ sandbox: true | nodeIntegration: false
┌───────────────────────────────▼────────────────────────────────────┐
│ Accessible Renderer UI (index.html / styles.css / app.js)          │
│   1. Explicit Consent & Privacy Gate + Camera Selector             │
│   2. Live Dashboard (Pulse, Breathing, HRV, Sparklines, Validation)│
│   3. Adaptive Strain-Drift Nudge + 60s Breathing Pacer (4-4-6/4-7-8)│
│   4. Zero-Retention Session Summary + Optional Local JSON Export   │
└────────────────────────────────────────────────────────────────────┘
```

---

## ♿ Accessibility & Usability Highlights

- Neutral, non-judgmental status labels relative to your **own** baseline (*Settled / Engaged / Elevated*).
- High-contrast **Dark & Light modes** (WCAG AA+).
- **Reduced Motion toggle** (respects OS `prefers-reduced-motion`).
- **Privacy View toggle** stops video frame IPC completely while sensing continues calmly behind an orb.
- **Optional Web Audio chimes** on gentle reset nudges and breathing pacer transitions.
- **Keyboard shortcuts:** `Esc` (instant stop & clear), `B` (open 60s breathing pacer).

---

## 🚀 Setup & Run

### Prerequisites
- Node.js `>= 20.0.0` (tested on Node `v22.23.5`, Linux x64 glibc `>= 2.35`)
- Standard webcam (or virtual webcam such as Iriun Webcam)
- Presage API Key from https://physiology.presagetech.com

### Installation

```bash
git clone https://github.com/mosyan/FocusPulse-presagetech.git
cd FocusPulse-presagetech

cp .env.example .env
# Edit .env and set PRESAGE_API_KEY=your_key_here

npm install
```

### Verify Camera & Native SDK (Smoke Test)

```bash
npm run smoke-sdk
```

*(Verified on Intel Core i3-3110M Ivy Bridge — `AVX`, no `AVX2` — `@smartspectra/node-sdk@3.5.0` runs natively with live V4L2 camera discovery and face/chest validation.)*

### Run Unit Tests & Launch App

```bash
npm test      # Runs BaselineEngine unit tests (4/4 PASS)
npm start     # Launches FocusPulse Electron desktop app
```

---

## 📋 Documentation & Challenge Submission

- [docs/CONSENT_AND_PRIVACY.md](./docs/CONSENT_AND_PRIVACY.md) — Full camera consent, storage, retention, deletion, and SDK telemetry disclosure.
- [docs/DEVTO_SUBMISSION.md](./docs/DEVTO_SUBMISSION.md) — Official `#presagechallenge` submission draft.
- [MILESTONES.md](./MILESTONES.md) — Development & verification log.

## 📄 License

MIT License — Mochamad Syaiful Anwar (`@mosyan`).
