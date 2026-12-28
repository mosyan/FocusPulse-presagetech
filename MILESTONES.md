# 🗺️ Project Milestones — FocusPulse (`#presagechallenge`)

> **Challenge:** Presage SmartSpectra SDK Challenge: Round Two  
> **Track:** Best Accessibility or Wellbeing Use (+ Overall Human-Sensing App)  
> **Status:** **SUBMITTED & LIVE** — published `2026-12-28 14:51:08 WIB` (8 minutes before cutoff)  
> **Live Post:** https://dev.to/mosyan/i-built-the-same-bio-aware-companion-three-ways-electron-372-kb-cqt6-and-android-kotlin-4e46

---

## Phase 0 — Bootstrap & Hardware/SDK Compatibility Gate
- [x] Pre-flight check workstation (`Intel Core i3-3110M` Ivy Bridge AVX/no-AVX2, 15 GiB RAM, Node `v22.23.5`, CMake `4.3.4`, g++ `16.2.0`, `/dev/video0..2`).
- [x] Initialize repo connected to `https://github.com/mosyan/FocusPulse-presagetech` (`public`, MIT license, 16 topics).
- [x] Configure `PRESAGE_API_KEY` locally in git-ignored `.env`.
- [x] Pass `@smartspectra/node-sdk@3.5.0` smoke test on Ivy Bridge Linux (`dd6acb2`).

## Phase 1 — Core Engine, IPC Bridge & YU12 Virtual Camera Fix
- [x] Implement `src/main/baselineEngine.js` with full unit tests (`npm test`, **7/7 PASS**, `b16df54`).
- [x] Implement `src/main/spectraService.js` decoding 12+ real SmartSpectra signals (`3dd5a9a`).
- [x] Fix Linux `v4l2_camera_source.cc:536` `YU12` rejection (Iriun Webcam) via zero-sudo in-memory `ffmpeg` bridge at 31 fps (`a12b4b4`).
- [x] Implement hardened `src/main/main.js` and `src/main/preload.cjs` (`contextIsolation`, `sandbox`, strict CSP).

## Phase 2 — 4-Tab Studio UI, Branding, i18n & Cross-Platform CI
- [x] Build Consent Gate, 4-tab Studio (`Overview`, `Signals Lab`, `Reset Pacer`, `Settings & Log`), and Zero-Retention Summary (`b4faa8a`).
- [x] Add custom SVG/PNG/ICO brand icon + Linux menu installer (`4472672`).
- [x] Add bilingual `EN | ID` switcher (default `EN`, `92fd40a`).
- [x] Add `electron-builder.yml` + GitHub Actions Desktop CI (Linux/Windows/macOS `arm64`, `713087f`).

## Phase 3 — Full Native C++20/Qt6 & Android Kotlin Companion
- [x] Build **372 KB** native C++20 + Qt 6 edition via `dlopen("libsmartspectra_capi.so")` + zero-dependency protobuf wire decoder (`9672dc5`).
- [x] Build native Kotlin Android Desk Companion `v1.0` → `v1.1` (full 4-tab parity, `9d9ca0b`, `6394c3f`) + cloud APK GitHub Actions workflow (`8b8018d`).
- [x] Test live on Android phone (`92s` *"Shallow"* singing test → caught calibration poisoning, shipped Clean Calibration Guard, coaching chips, Dismiss `✕`, & wave legend in `v1.2.0`, `031b870`).
- [x] Verify calm `534s` (8m 54s) Android session (`17.5 rpm` baseline, Comfort `89`, `103` blinks, `37s` reset, exact `180.0s` cooldown).

## Phase 4 — Final Release & DEV.to Submission
- [x] Publish demo video on YouTube: https://youtu.be/58XafoIyAPU
- [x] Rewrite DEV.to submission around 3-runtime story + real bug fixes (`39dece1`, `cb5e934`, `101a03f`).
- [x] Set GitHub repo `public`, update About + 16 topics + Website URL, and publish live on DEV.to (`HTTP 200`, 10/10 audit PASS).
- [x] Polish final `README.md`, `MILESTONES.md`, and tag `v2.0.0` GitHub Release.
