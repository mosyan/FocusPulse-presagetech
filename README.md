# 🫧 FocusPulse

**Calm Coding & Strain-Aware Break Guard — Powered by Presage SmartSpectra SDK**

> Built for the **DEV.to [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09) (`#presagechallenge`)** — Target Category: **Best Accessibility or Wellbeing Use**.

FocusPulse is an opt-in, privacy-first desktop wellbeing companion built with **Electron + Node.js + `@smartspectra/node-sdk`**. It responds in real time to contactless signals from a standard webcam (breathing rate, pulse, and HRV/calm trend) to help developers and students notice rising tension during long sessions and reset with a live, bio-responsive breathing pacer.

---

## 🛡️ Non-Medical & Privacy-First Guarantee

- **Not a medical device:** FocusPulse provides everyday focus comfort, pacing, and wellbeing awareness only — zero diagnosis or treatment claims.
- **Explicit Consent Gate:** The camera **never** activates automatically. Users must review and accept the camera consent & data handling notice before starting.
- **Zero Video Retention:** Video frames are processed locally on-device and never recorded, saved, or uploaded.
- **Telemetry Off by Default:** SmartSpectra SDK telemetry is exposed as a clear opt-in toggle (`enableTelemetry: false` by default).
- **One-Click Kill Switch:** Press `Esc` or click **Stop & Clear** at any time to immediately halt camera capture and wipe all in-memory session metrics.

---

## 📋 Documentation

- [MILESTONES.md](./MILESTONES.md) — Step-by-step build, testing, and submission checklist.

## 🚀 Quick Start (Coming in Phase 1)

```bash
cd /home/mosyans/Projects/FocusPulse
cp .env.example .env
# Add your PRESAGE_API_KEY in .env
npm install
npm run smoke-sdk   # Verify SmartSpectra native binary + webcam
npm start
```

## 📄 License

MIT License — Mochamad Syaiful Anwar (`@mosyan`).
