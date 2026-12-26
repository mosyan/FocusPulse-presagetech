# 🗺️ Project Milestones — FocusPulse (`#presagechallenge`)

> **Challenge:** Presage SmartSpectra SDK Challenge: Round Two  
> **Track:** Best Accessibility or Wellbeing Use (+ Overall)  
> **Deadline:** December 27, 2026 11:59 PM PT *(December 28, 2026 14:59 WIB)*

---

## Phase 0 — Bootstrap & Hardware/SDK Compatibility Gate
- [x] Pre-flight check workstation (`Intel Core i3-3110M` AVX/no-AVX2, 15 GiB RAM, Node `v22.23.5`, CMake `4.3.4`, g++ `16.2.0`, `/dev/video0..2`).
- [x] Create `/home/mosyans/Projects/FocusPulse`, `README.md`, `MILESTONES.md`, `.env.example`, `.gitignore`, and Git repo (`main`).
- [x] Add `PRESAGE_API_KEY` to local `.env` (git-ignored).
- [x] Connect GitHub remote repository (`https://github.com/mosyan/FocusPulse-presagetech`).
- [x] Install `@smartspectra/node-sdk@3.5.0` & Electron and pass headless SDK smoke test on local Ivy Bridge hardware (`dd6acb2`).

## Phase 1 — Core Engine & Electron IPC Bridge
- [x] Implement `src/main/baselineEngine.js` + unit tests (`node --test`, 4/4 PASS, `57239b2`).
- [x] Implement `src/main/spectraService.js` (strict consent + `enableTelemetry: false` default).
- [x] Implement hardened `src/main/main.js` and `src/main/preload.cjs` (`0c520cc`).

## Phase 2 — Consent-First Accessible UI & Breathing Pacer
- [x] Consent & Data Handling gate screen.
- [x] Live Dashboard (pulse, breathing rate, HRV trend, sparklines, signal quality warnings, privacy-only orb mode).
- [x] Adaptive Break Guard + interactive Breathing Pacer orb with Before/After reset delta.
- [x] Accessibility features (WCAG AA+, dark/light mode, reduced-motion, keyboard shortcuts, optional Web Audio cues).
- [x] In-memory Session Summary + Wipe Session Now + optional local JSON export (`8f51039`).

## Phase 3 — Live Camera Verification & Demo Video
- [ ] Launch Electron GUI (`npm start`) and verify end-to-end with live webcam / Iriun Webcam.
- [ ] Record 60–90s demo video showing consent gate, live signals, pacer reset, and kill switch.

## Phase 4 — Final Docs, Public Release & DEV.to Submission
- [x] Finalize `README.md`, `docs/CONSENT_AND_PRIVACY.md`, and `docs/DEVTO_SUBMISSION.md`.
- [ ] Make GitHub repo **Public**, tag `v1.0.0`, and push final docs + demo video link.
- [ ] Publish on DEV.to with `#devchallenge` + `#presagechallenge` before December 28, 2026 14:59 WIB!
