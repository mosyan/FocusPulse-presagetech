# 🗺️ Project Milestones — FocusPulse (`#presagechallenge`)

> **Challenge:** Presage SmartSpectra SDK Challenge: Round Two  
> **Track:** Best Accessibility or Wellbeing Use (+ Overall)  
> **Deadline:** December 27, 2026 11:59 PM PT *(December 28, 2026 14:59 WIB)*

---

## Phase 0 — Bootstrap & Hardware/SDK Compatibility Gate
- [x] Pre-flight check workstation (`Intel Core i3-3110M` AVX/no-AVX2, 15 GiB RAM, Node `v22.23.5`, CMake `4.3.4`, g++ `16.2.0`, `/dev/video0..2`).
- [x] Create `/home/mosyans/Projects/FocusPulse`, `README.md`, `MILESTONES.md`, `.env.example`, `.gitignore`, and Git repo (`main`).
- [ ] Add `PRESAGE_API_KEY` to local `.env` (git-ignored).
- [ ] Connect GitHub remote repository (`https://github.com/mosyan/FocusPulse`).
- [ ] Install `@smartspectra/node-sdk` & Electron and pass headless SDK smoke test on local hardware.

## Phase 1 — Core Engine & Electron IPC Bridge
- [ ] Implement `src/main/baselineEngine.js` + unit tests (`node --test`).
- [ ] Implement `src/main/spectraService.js` (strict consent + `enableTelemetry: false` default).
- [ ] Implement hardened `src/main/main.js` and `src/main/preload.js`.

## Phase 2 — Consent-First Accessible UI & Breathing Pacer
- [ ] Consent & Data Handling gate screen.
- [ ] Live Dashboard (pulse, breathing rate, HRV trend, sparklines, signal quality warnings, privacy-only orb mode).
- [ ] Adaptive Break Guard + interactive Breathing Pacer orb with Before/After reset delta.
- [ ] Accessibility features (WCAG AA+, dark/light mode, reduced-motion, keyboard shortcuts, optional Web Audio cues).
- [ ] In-memory Session Summary + Wipe Session Now + optional local JSON export.

## Phase 3 — Live Camera Verification & Demo Video
- [ ] Verify end-to-end with real webcam / Iriun Webcam.
- [ ] Record 60–90s demo video showing consent gate, live signals, pacer reset, and kill switch.

## Phase 4 — Final Docs, Public Release & DEV.to Submission
- [ ] Finalize `README.md`, `docs/CONSENT_AND_PRIVACY.md`, and `docs/DEVTO_SUBMISSION.md`.
- [ ] Make GitHub repo **Public**, tag `v1.0.0`, and push.
- [ ] Publish on DEV.to with `#presagechallenge` before December 28, 2026 14:59 WIB!
