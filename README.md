<div align="center">

<img src="./assets/focuspulse.svg" alt="FocusPulse Logo" width="104" height="104" />

# FocusPulse

### Calm Coding & Bio-Aware Studio — Powered by Presage SmartSpectra SDK

[![Live Post](https://img.shields.io/badge/DEV.to-Live%20Submission-0a0a0a?style=for-the-badge&logo=devdotto&logoColor=white)](https://dev.to/mosyan/i-built-the-same-bio-aware-companion-three-ways-electron-372-kb-cqt6-and-android-kotlin-4e46)
[![Demo Video](https://img.shields.io/badge/YouTube-Live%20Demo-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://youtu.be/58XafoIyAPU)
[![SmartSpectra](https://img.shields.io/badge/SmartSpectra%20SDK-v3.5.0-7e97ff?style=for-the-badge)](https://smartspectra.presagetech.com/)
[![CI Desktop](https://img.shields.io/github/actions/workflow/status/mosyan/FocusPulse-presagetech/build.yml?style=for-the-badge&label=Desktop%20CI)](https://github.com/mosyan/FocusPulse-presagetech/actions/workflows/build.yml)
[![CI Android](https://img.shields.io/github/actions/workflow/status/mosyan/FocusPulse-presagetech/android.yml?style=for-the-badge&label=Android%20APK%20CI)](https://github.com/mosyan/FocusPulse-presagetech/actions/workflows/android.yml)
[![Tests](https://img.shields.io/badge/Unit%20Tests-7%2F7%20PASS-52d69c?style=for-the-badge)](#testing--verification)
[![License: MIT](https://img.shields.io/badge/License-MIT-f5c451?style=for-the-badge)](./LICENSE)

**One consent-first, zero-video-retention bio-aware wellbeing companion built three ways — Electron, a `372 KB` native C++20/Qt6 binary, and a native Kotlin Android APK — turning 12+ real-time SmartSpectra signals into calm breathing pacing, eye-strain protection, and meeting-safe break awareness.**

[Three Editions](#-three-editions-in-one-repo) · [Features](#-studio-tour) · [Live Signals](#-multi-modal-smartspectra-signals-12-real-parameters) · [Real Test Data](#-verified-on-device-results) · [Quick Start](#-quick-start) · [Live DEV.to Post](https://dev.to/mosyan/i-built-the-same-bio-aware-companion-three-ways-electron-372-kb-cqt6-and-android-kotlin-4e46)

</div>

---

## 🏗️ Three Editions in One Repo

| Edition | Stack & SDK Surface | Output / Size | Highlights |
| :--- | :--- | :---: | :--- |
| **Desktop (Electron)** | Electron 35 + Node.js 22 + `@smartspectra/node-sdk@3.5.0` | Win / Mac / Linux installers (CI green) | Rapid 4-tab Studio, hardened IPC, `EN`/`ID`, auto `ffmpeg` `YU12` bridge |
| **Desktop (Full Native)** | Pure **C++20 + Qt 6.11.2** + `dlopen("libsmartspectra_capi.so")` | **`372 KB`** ELF binary | Zero Chromium/Node.js/`protoc`, built for legacy **Ivy Bridge i3-3110M (no AVX2)** |
| **Android Companion** | Native **Kotlin** + `com.presagetech:smartspectra:3.5.0` + CameraX | **`30.6 MB`** `arm64-v8a` APK (`v1.2.0`) | Desk companion with **haptic nudges**, Privacy Mode, Clean Calibration Guard, JSON/CSV Share |

---

> [!IMPORTANT]
> **Non-Medical Disclaimer:** FocusPulse is designed strictly for everyday focus comfort, breathing pacing, eye-rest reminders, and wellbeing awareness. It is **not** a medical device and makes **no** diagnosis, treatment, or clinical decision-making claims. All comfort states (*Settled / Engaged / Elevated*) are computed strictly relative to the user's **own** session calibration baseline.

---

## 💡 Why FocusPulse?

Most productivity timers are **blind countdowns** — they blare Pomodoro alarms right when you're calm in deep flow, or stay completely silent while your breathing turns shallow and your blink rate drops during a marathon debugging session.

**FocusPulse** adapts gently to your **own** live signals captured through a standard webcam (no wearables required):
- **Learns *your* baseline first** (adaptive 30-second calibration — never rigid population thresholds).
- **Protects your eyes** with rising-edge blink detection feeding a **20-20-20 Eye-Strain Guard**.
- **Respects your meetings** by automatically pausing nudges when it detects you're speaking (**Meeting-Safe Mode**).
- **Keeps you in total control** with an explicit Consent Gate, **Privacy Orb Mode** (stops preview pixel IPC), **default-OFF SDK telemetry**, and a single-key **`Esc` Stop & Clear** kill switch.

---

## ✨ Studio Tour

| Screen / Tab | What You Get |
| :--- | :--- |
| **Consent & Setup Gate** | Two-column opt-in screen blocking camera access until explicit consent. Includes camera device selector, initial sensitivity preset (`Gentle` / `Balanced` / `Active`), opt-in signal bundle toggles (`Face & Eye Care`, `EDA Proxy`), and default-OFF SmartSpectra SDK telemetry toggle. |
| **Tab 1 — `Overview`** | Animated SVG **Focus Comfort Ring (`0–100`)**, 4 KPI cards (`Breathing Rate`, `Pulse`, `HRV RMSSD`, `Blink Rate`), overlaid **Dual Respiratory Waveform** (Chest vs. Abdomen + live abdomen share %), **Arterial Pulse PPG-like Waveform** (+ PRQ ratio), live FPS chip, positioning/lighting guide, and toggleable **Privacy View Orb**. |
| **Tab 2 — `Signals Lab`** | Full **HRV & Cardio-Respiratory Suite** (`RMSSD`, `SDNN`, `Mean NN`, `Baevsky Index`, `PRQ`, Chest-vs-Abdomen balance meter), **EDA Proxy Trace** (honest ~35s warmup indicator), **Facial Expression confidence bars**, and 40-sample history sparklines. |
| **Tab 3 — `Reset Pacer (B)`** | 4 interactive rituals: **4-4-6 Exhale Reset**, **4-7-8 Deep Calm**, **Box Breathing 4-4-4-4**, and **20-20-20 Eye Rest**. Glowing halo orb synced to live pulse/breathing readouts, optional Web Audio transition chimes, and real **Before vs. After Reset Delta** card. |
| **Tab 4 — `Settings & Log`** | Live sensitivity presets, breathing/pulse drift threshold sliders, focus block timer (5–60 min), **Eye-Strain Guard** & **Meeting-Safe Mode** toggles, in-memory session event timeline, and optional anonymized **JSON / CSV export**. |
| **Zero-Retention Summary** | Displayed immediately on **Stop & Clear (`Esc`)** — summarizes duration, comfort score, resets, eye rests, blinks, and baselines. Click **Wipe Session & Return** to erase all RAM buffers instantly. |

---

## 📡 Multi-Modal SmartSpectra Signals (12+ Real Parameters)

Every metric rendered in FocusPulse comes directly from **`@smartspectra/node-sdk@3.5.0`** (zero mock or synthetic data in live sessions):

| SDK Bundle | Signal / Parameter | Protobuf Path | Unit | Role in FocusPulse |
| :--- | :--- | :--- | :---: | :--- |
| **Core** (`breathingMetrics`) | Breathing Rate | `breathing.rate` | `rpm` | Primary KPI, calibration, drift detection & reset delta |
| **Core** (`breathingMetrics`) | Chest Breathing Wave | `breathing.upperTrace` | trace | Dual-wave respiratory plot (teal) |
| **Core** (`breathingMetrics`) | Abdomen Breathing Wave | `breathing.lowerTrace` | trace | Dual-wave plot (indigo) + **Abdomen Share %** meter |
| **Core** (`cardioMetrics`) | Pulse Rate | `cardio.pulseRate` | `bpm` | Primary KPI, calibration, drift detection & reset delta |
| **Core** (`cardioMetrics`) | Arterial Pressure Wave | `cardio.arterialPressureTrace` | trace | Live PPG-like pulse waveform |
| **Core** (`cardioMetrics`) | Pulse-Respiration Quotient | `cardio.pulseRespirationQuotient` | ratio | Cardio-respiratory coupling readout in Overview & Lab |
| **Core** (`cardioMetrics`) | HRV — RMSSD | `cardio.hrv[].rmssd` | `ms` | Overview KPI & Signals Lab |
| **Core** (`cardioMetrics`) | HRV — SDNN / Mean NN / Baevsky | `cardio.hrv[]` | `ms` / idx | Full autonomic balance panel in Signals Lab |
| **Opt-in** (`faceMetrics`) | Blink Detection → Blink Rate | `face.blinking` | `/min` | Rising-edge blink counter powering **20-20-20 Eye Guard** |
| **Opt-in** (`faceMetrics`) | Talking Detection | `face.talking` | bool | Powers **Meeting-Safe Mode** (pauses nudges while speaking) |
| **Opt-in** (`faceMetrics`) | Facial Expressions | `face.expression.scores` | `%` | Neutral confidence bars in Signals Lab |
| **Opt-in** (`edaMetrics`) | EDA Proxy Trace | `eda.trace` | trace | Autonomic trend plot (~35s warmup) in Signals Lab |
| **Pipeline** | Validation & Readiness | `validationStatus` | code/hint | Honest positioning & lighting guidance strip |
| **Pipeline** | Local Preview Frames | `videoOutput` | ~10 fps | Throttled local canvas (dropped if **Privacy View** is ON) |

---

## 🧭 Architecture & Security Model

FocusPulse runs **`@smartspectra/node-sdk`** strictly inside the hardened **Electron Main Process** — keeping `PRESAGE_API_KEY` completely unreachable from the renderer UI:

```mermaid
flowchart LR
    CAM["Webcam (/dev/video*)"] --> SDK["SmartSpectra SDK v3.5.0<br/>(Main Process Only)"]
    ENV[".env<br/>PRESAGE_API_KEY"] -.-> SDK
    SDK --> SVC["SpectraService<br/>(src/main/spectraService.js)"]
    SVC -->|"Derived numbers"| ENG["BaselineEngine<br/>(src/main/baselineEngine.js)"]
    SVC -->|"Throttled ~10fps<br/>(dropped in Privacy View)"| IPC["contextBridge Preload<br/>(sandbox: true)"]
    ENG -->|"Comfort state, nudges,<br/>blink rate, deltas"| IPC
    IPC --> UI["4-Tab Accessible Studio UI<br/>(src/renderer/*)"]
```

### Adaptive Guard Flow

```mermaid
stateDiagram-v2
    [*] --> ConsentGate
    ConsentGate --> Calibrating: Explicit Consent + Start
    Calibrating --> Settled: 30s baseline locked
    Settled --> Engaged: Mild drift above baseline
    Engaged --> Elevated: Sustained drift
    Elevated --> Nudge: Not speaking & cooldown clear
    Elevated --> MeetingPaused: Talking detected (Meeting-Safe)
    Nudge --> ResetPacer: Start 4-4-6 / 4-7-8 / Box / 20-20-20
    ResetPacer --> Settled: Save Before/After Delta
    Settled --> Summary: Stop & Clear (Esc)
    Summary --> ConsentGate: Wipe Session RAM
```

### Electron Hardening
- `contextIsolation: true` · `nodeIntegration: false` · `sandbox: true`
- Strict Content Security Policy (`default-src 'self'`)
- CommonJS `preload.cjs` exposes only validated `focuspulse:*` IPC methods
- Renderer never accesses `fs`, `process.env`, Node APIs, or `PRESAGE_API_KEY`

---

## 🛡️ Privacy, Consent & Non-Medical Guarantee

| Data Type | Saved to Disk? | Sent to AI / LLM? | Retention | Deletion |
| :--- | :---: | :---: | :--- | :--- |
| Raw camera frames | **No** | **No** | Transient in RAM only | Instant on `Stop & Clear` (`Esc`) |
| Derived signals & sparklines | **No** | **No** | In-memory ring buffers (current session) | Instant via **Wipe Session & Return** |
| Session Summary JSON / CSV | **Only on manual Export** | **No** | User-controlled local file | Delete file manually |
| SmartSpectra SDK Telemetry | — | — | **Overridden to `enableTelemetry: false` (OFF by default)** | Opt-in toggle on Consent Screen |

Read the full disclosure in [docs/CONSENT_AND_PRIVACY.md](./docs/CONSENT_AND_PRIVACY.md).

---

## ♿ Accessibility, Languages & Keyboard Controls

- **Bilingual interface (`EN` / `ID`, default `EN`)** — instant topbar toggle covering every screen, tab, tooltip, pacer cue, and summary card
- **High-contrast Dark & Light themes** (WCAG AA+)
- **Reduced Motion toggle** (automatically respects OS `prefers-reduced-motion`)
- **Privacy View toggle** hides the webcam feed completely and stops frame IPC
- **Optional Web Audio chimes** for low-vision / eyes-closed pacing cues
- **ARIA live regions** for positioning hints and gentle break suggestions
- **Custom SVG/PNG/ICO brand icon** installed in the taskbar, app header, and Linux app menu (`./scripts/install-desktop.sh`)

| Shortcut | Action |
| :---: | :--- |
| <kbd>B</kbd> | Jump straight to the **Reset Pacer** tab during a session |
| <kbd>Esc</kbd> | **Emergency Stop & Clear** — halt camera immediately & open summary |

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** `>= 20.0.0` (verified on `v22.23.5`)
- **OS:** Linux x64 (glibc `>= 2.35`), Linux ARM64, macOS Apple Silicon, or Windows x64
- **Camera:** Built-in webcam or virtual webcam (e.g., Iriun Webcam)
- **Presage API Key:** Create one free at [physiology.presagetech.com](https://physiology.presagetech.com)

### Install & Run

```bash
# 1. Clone the repository
git clone https://github.com/mosyan/FocusPulse-presagetech.git
cd FocusPulse-presagetech

# 2. Configure your API key locally (never committed — git-ignored)
cp .env.example .env
# Edit .env and set PRESAGE_API_KEY=your_presage_api_key_here

# 3. Install dependencies (includes @smartspectra/node-sdk@3.5.0 & Electron)
npm install

# 4. Run hardware & camera smoke test
npm run smoke-sdk

# 5. Run unit tests
npm test

# 6. Launch FocusPulse Studio
npm start

# Optional: install taskbar/application menu icon on Linux
./scripts/install-desktop.sh
```

### Cross-Platform Builds (GitHub Actions)

Every push to `main` (and every `v*` tag release) runs unit tests and builds native installers via [`.github/workflows/build.yml`](./.github/workflows/build.yml) and [`electron-builder.yml`](./electron-builder.yml):
- **Linux (`x64`)**: `.AppImage` + `.deb`
- **Windows (`x64`)**: NSIS installer + portable `.exe`
- **macOS (`arm64` Apple Silicon)**: `.dmg` + `.zip`

### Full Native C++20 + Qt 6 Build (Zero Electron — 372 KB Binary!)

Prefer zero Electron / Chromium? FocusPulse also ships a **100% native C++20 + Qt 6** edition inside [`native/`](./native/) that `dlopen()`s **`libsmartspectra_capi.so`** directly with a zero-dependency protobuf wire decoder, native `QPainter` waveforms/breathing orb, `EN`/`ID` switcher, and built-in `ffmpeg` Iriun Webcam bridge:

```bash
cd native
cmake -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build -j4
./build/focuspulse-native
```

### Android Desk Companion (Native Kotlin — GitHub Actions APK!)

Don't want to mess with webcams or Iriun on a laptop? Prop your Android phone next to your laptop! [`android/`](./android/) ships a **100% native Kotlin** FocusPulse Desk Companion powered by **`com.presagetech:smartspectra:3.5.0`** (CameraX, haptic nudges, Privacy Mode, `EN`/`ID` switcher, Comfort Ring, waveforms, breathing orb, and zero-retention summary).

- Every push to `android/` triggers [`.github/workflows/android.yml`](./.github/workflows/android.yml) and uploads a ready-to-install **`FocusPulse-Android-arm64.apk`** artifact.
- Enter your Presage API key once inside the app (stored only locally in device `SharedPreferences`), or set `PRESAGE_API_KEY` as a GitHub Actions Secret before building.

> [!NOTE]
> Packaged binaries intentionally exclude `.env`. Users add their own `PRESAGE_API_KEY` locally via environment variables or `.env` next to the app.

> [!TIP]
> **Verified on Legacy Hardware & Phone Webcams!** FocusPulse and `@smartspectra/node-sdk@3.5.0` were verified natively on an **Intel Core i3-3110M (Ivy Bridge, AVX / no-AVX2), 15 GiB RAM, Kali GNU/Linux Rolling** with `Lenovo EasyCamera` (`/dev/video1`, native `YUYV`) and `Iriun Webcam` (`/dev/video0`, `YU12` phone camera).
> Linux virtual cameras that only expose `YU12` (like Iriun Webcam) are **automatically bridged in-memory via `ffmpeg` → `useCustomInput()` (`yuyv422` at 640×360, ~31 fps)** — zero `sudo`, zero extra loopback setup, and zero disk writes.

---

## 🧪 Testing & Verification

```bash
npm test          # node --test tests/*.test.js  -> 7/7 PASS
npm run smoke-sdk # Live native SDK + camera + API auth check
```

Unit tests cover:
1. Personal baseline calibration gating (duration + minimum valid samples)
2. Sustained drift nudge detection & cooldown enforcement
3. **Meeting-Safe Mode** suppression while talking
4. Rising-edge blink deduplication & 20-20-20 eye-rest counter
5. Live sensitivity preset updates without wiping active calibration
6. Breathing pacer **Before vs. After** delta calculations
7. Full zero-retention RAM wipe on `reset()`

---

## 📊 Verified On-Device Results

Real exported telemetry from **FocusPulse Android** comparing a casual singing test against a calm **8m 54s (534s)** session:

| Metric | Test 1: Singing *"Shallow"* (92s) | Test 2: Calm Session (534s / 8m 54s) |
| :--- | :---: | :---: |
| **Baseline Breathing** | `26.1 rpm` *(caught calibration poisoning → fixed in `v1.2.0`)* | **`17.5 rpm`** *(realistic resting)* |
| **Baseline Pulse** | `90.8 bpm` | `93.3 bpm` |
| **Comfort Score** | `100` *(stuck)* | **`89`** *(dynamic)* |
| **Total Blinks** | `5` *(fired `20-20-20` eye nudge)* | **`103`** *(~11.6 /min)* |
| **Guided Resets Completed** | `0` | **`1`** *(37s breathing reset)* |
| **Breathing Nudges** | `0` | **`3`** *(exact **180.0s** cooldown verified)* |

Watch the live Android demo: **[youtu.be/58XafoIyAPU](https://youtu.be/58XafoIyAPU)**

---

## 📁 Project Structure

```text
FocusPulse-presagetech/
├── .github/workflows/
│   ├── build.yml                # Cross-platform Electron CI (Linux/Win/macOS)
│   └── android.yml              # Cloud Gradle APK builder (arm64-v8a)
├── android/                     # Native Kotlin + CameraX Desk Companion (v1.2.0)
│   └── app/src/main/java/com/mosyan/focuspulse/
│       ├── MainActivity.kt      # 4-tab Studio UI, haptics, chimes, Dark/Light & Share
│       ├── BaselineEngine.kt    # Clean Calibration Guard, deltas & event timeline
│       └── I18n.kt              # Bilingual EN/ID strings (default EN)
├── assets/                      # Master SVG icon + multi-size PNG/ICO exports
├── docs/
│   ├── CONSENT_AND_PRIVACY.md   # Full camera, retention & SDK telemetry disclosure
│   └── DEVTO_SUBMISSION.md      # Published #presagechallenge submission article
├── native/                      # Full Native C++20 + Qt 6 edition (372 KB binary)
│   ├── CMakeLists.txt
│   └── src/
│       ├── smartspectra_capi.h  # Runtime dlopen() mirror of libsmartspectra_capi.so
│       ├── proto_decoder.hpp    # Zero-dependency protobuf wire decoder
│       ├── baseline_engine.hpp  # C++20 adaptive baseline & eye-strain guard
│       ├── spectra_worker.*     # C API worker + ffmpeg YU12 virtual camera bridge
│       ├── widgets.hpp          # QPainter gauge, waveforms, balance bar & breath orb
│       ├── i18n.hpp             # Bilingual EN/ID strings (default EN)
│       └── main_window.*        # 3-screen, 4-tab native desktop Studio UI
├── scripts/
│   ├── smoke-sdk.mjs            # Headless SmartSpectra SDK & camera compatibility test
│   └── install-desktop.sh       # Linux desktop menu + hicolor icon installer
├── src/                         # Electron 35 + @smartspectra/node-sdk@3.5.0 edition
│   ├── main/                    # main.js, preload.cjs, spectraService.js, baselineEngine.js
│   └── renderer/                # index.html, styles.css, app.js, i18n.js, focuspulse.svg
├── tests/
│   └── baselineEngine.test.js   # Node built-in test runner suite (7/7 PASS)
├── electron-builder.yml         # AppImage/deb, NSIS/portable exe, dmg/zip packaging
├── .env.example                 # Safe configuration template (never bundled)
├── LICENSE                      # MIT License
├── MILESTONES.md                # Full engineering & submission log
├── package.json
└── README.md
```

---

## 📄 Documentation & Submission

- **Live DEV.to Submission (`#presagechallenge`):** [I Built the Same Bio-Aware Companion Three Ways](https://dev.to/mosyan/i-built-the-same-bio-aware-companion-three-ways-electron-372-kb-cqt6-and-android-kotlin-4e46)
- **Live Demo Video:** [youtu.be/58XafoIyAPU](https://youtu.be/58XafoIyAPU)
- **Consent & Telemetry Disclosure:** [docs/CONSENT_AND_PRIVACY.md](./docs/CONSENT_AND_PRIVACY.md)
- **Submission Source Copy:** [docs/DEVTO_SUBMISSION.md](./docs/DEVTO_SUBMISSION.md)
- **Milestones Log:** [MILESTONES.md](./MILESTONES.md)

## 🤝 Author & License

Built by **Mochamad Syaiful Anwar** ([@mosyan](https://github.com/mosyan)) for the **DEV.to Presage SmartSpectra SDK Challenge: Round Two**.

Released under the **MIT License**. Note: `@smartspectra/node-sdk` is governed by Presage Technologies' proprietary SDK license and bundled third-party notices inside `node_modules/@smartspectra/node-sdk/`.
