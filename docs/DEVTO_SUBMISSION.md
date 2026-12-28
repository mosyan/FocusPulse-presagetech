---
title: "I Built the Same Bio-Aware Companion Three Ways — Electron, 372 KB C++/Qt6, and Android Kotlin (Because Laptop Webcams Were Too Annoying)"
published: false
tags: devchallenge, presagechallenge, kotlin, cpp
---

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

> **Non-Medical Disclaimer:** FocusPulse is strictly for everyday focus comfort, eye-rest reminders, and breathing pacing — **not** a medical device, diagnosis, or treatment. All comfort scores are computed strictly relative to each user's **own** live calibration baseline.

---

## What I Built

Most productivity timers are blind countdowns — they blare alarms when you're calm in deep flow, and stay completely silent when your breathing turns shallow and your blink rate drops during a marathon debugging session.

**FocusPulse** is a consent-first, zero-video-retention wellbeing companion that reads **12+ real-time physiological signals** from a standard camera (no wearables!) and gently nudges you to breathe or rest your eyes — while staying quiet whenever you're speaking in a meeting.

The twist? **I ended up building FocusPulse three completely different ways inside one repository** — each driven by a real hardware or usability problem I hit while actually trying to use it:

| Edition | Stack & SDK Surface | Size / Artifact | Why I Built It |
| :--- | :--- | :---: | :--- |
| **Desktop (Electron)** | Electron 35 + Node.js 22 + `@smartspectra/node-sdk@3.5.0` | Win / Mac / Linux installers (CI green) | Fastest way to prototype the full 4-tab Studio UI & ship cross-platform packages |
| **Desktop (Full Native)** | Pure **C++20 + Qt 6.11.2** + `dlopen("libsmartspectra_capi.so")` | **`372 KB`** ELF binary | Electron felt heavy on my **Intel Core i3-3110M (Ivy Bridge, no AVX2)** — zero Chromium, zero Node.js, zero `protoc` dependency |
| **Android Companion** | Native **Kotlin** + `com.presagetech:smartspectra:3.5.0` + CameraX | **`30.6 MB`** `arm64-v8a` APK | Setting up a phone webcam on a laptop via Iriun/USB every day was annoying — propping the phone *next* to the laptop with subtle **haptics** is effortless |

Every edition shares the exact same **4-tab FocusPulse Studio** experience:
- **Consent & Setup Gate** before the camera ever opens (opt-in `Face & Eye Care` / `EDA Proxy` bundles, sensitivity presets, default-OFF SDK telemetry on desktop, local-only API key storage).
- **Overview:** Animated **Comfort Ring (`0–100`)**, 4 KPI cards (`Pulse`, `Breathing`, `HRV RMSSD`, `Blink Rate`), live **Dual Respiratory Trace** (Chest vs. Abdomen) + **Arterial Pulse PPG-like Waveform** + `PRQ`, **`Speaking · paused`** pill, and **Privacy View** orb.
- **Signals Lab:** Full HRV suite (`RMSSD`, `SDNN`, `Mean NN`, `Baevsky Index`, `PRQ`), Chest-vs-Abdomen balance bar, **EDA Proxy Trace** (~35s warmup), Top 5 **Facial Expression** bars, and 40-sample history sparklines.
- **Reset Pacer (`B`):** 4 interactive rituals (**4-4-6 Exhale**, **4-7-8 Deep**, **Box 4-4-4-4**, and **20-20-20 Eye Rest**) with live vitals, optional audio chimes, haptics on Android, and **Before vs. After Reset Deltas**.
- **Settings & Log:** Live presets (`Gentle`/`Balanced`/`Active`), drift threshold sliders, focus block timer, Eye-Strain & Meeting-Safe toggles, in-memory event timeline, and **JSON / CSV export** (native Share sheet on Android).
- **Zero-Retention Summary (`Esc` / `Stop`):** Immediately halts capture and wipes all RAM buffers on return.

---

## Demo

> **[INSERT 60–90s DEMO VIDEO / SCREEN RECORDING LINK HERE]**
>
> *Featuring real Android v1.2.0 desk-companion testing (live `Speaking · paused` suppression while singing, 20-20-20 low-blink guard firing at `5 → 0 /min`, smooth Pulse/Chest/Abdomen waveforms, Reset Pacer delta, and Zero-Retention Wipe) alongside the 372 KB native C++/Qt6 Linux build.*

*(Tip: add screenshots from your Android recording and Desktop Native window right here before hitting Publish!)*

---

## Code

**Public GitHub Repository:** https://github.com/mosyan/FocusPulse-presagetech

### Automated Cross-Platform CI (All Green)
- **Desktop (`Build Cross-Platform Releases`):** Tests + Linux (`.AppImage` / `.deb`), Windows (`NSIS` / portable `.exe`), macOS Apple Silicon (`.dmg` / `.zip`) — [CI run `51938840581`](https://github.com/mosyan/FocusPulse-presagetech/actions/runs/51938840581)
- **Android (`Build Android Companion APK`):** Built in the cloud on `ubuntu-24.04` (no local Android Studio required!) — [CI run `51938840588`](https://github.com/mosyan/FocusPulse-presagetech/actions/runs/51938840588)

### Quick Start

**1. Desktop (Electron)**
```bash
git clone https://github.com/mosyan/FocusPulse-presagetech.git
cd FocusPulse-presagetech
cp .env.example .env   # add your PRESAGE_API_KEY
npm install
npm test               # 7/7 passing unit tests
npm start
```

**2. Desktop (Full Native C++20 + Qt 6 — `372 KB`)**
```bash
cd native
cmake -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build -j4
./build/focuspulse-native
```

**3. Android Companion (`arm64-v8a`, Android 9+)**
Download `focuspulse-android-apk` from the latest green GitHub Actions run, install `FocusPulse-Android-arm64.apk`, paste your Presage API key once (stored locally on-device only), grant camera permission, and prop your phone beside your laptop.

---

## Prize Categories

- **Best Accessibility or Wellbeing Use** *(primary)* — consent-first calm focus & eye-strain companion, bilingual `EN | ID` UI, high-contrast Dark/Light themes, Privacy View, reduced motion, optional audio chimes, and haptic nudges on Android.
- **Overall Human-Sensing App** — exercises **three** official SmartSpectra SDK 3.5.0 surfaces (Node.js/Electron, C API via `dlopen()`, and Android Kotlin/CameraX) in one cohesive product.

---

## How I Used Presage's SmartSpectra SDK (12+ Real Signals)

Every single number on screen comes directly from **SmartSpectra SDK v3.5.0** — zero mock data:

| Bundle | Signal | Protobuf / Field | Used For |
| :--- | :--- | :--- | :--- |
| `breathingMetrics` | Breathing Rate | `breathing.rate` | Calibration, drift detection, reset deltas |
| `breathingMetrics` | Chest & Abdomen Waves | `upperTrace`, `lowerTrace` | Dual respiratory plot + Abdomen Share % |
| `cardioMetrics` | Pulse Rate | `cardio.pulseRate` | Calibration, drift detection, reset deltas |
| `cardioMetrics` | Arterial Pressure Wave | `arterialPressureTrace` | Live PPG-like pulse waveform |
| `cardioMetrics` | HRV Suite | `cardio.hrv` (`rmssd`, `sdnn`, `meanNn`, `baevsky`) | Autonomic balance panel in Signals Lab |
| Derived | PRQ Ratio | `pulse / breathing` | Cardio-respiratory coupling readout |
| `faceMetrics` (opt-in) | Blink Detection | `face.blinking` | Rising-edge counter → **20-20-20 Eye-Strain Guard** |
| `faceMetrics` (opt-in) | Talking Detection | `face.talking` | **Meeting-Safe Mode** (`Speaking · paused`) |
| `faceMetrics` (opt-in) | Facial Expressions | `face.expression.scores` | Top 5 neutral confidence bars |
| `edaMetrics` (opt-in) | EDA Proxy Trace | `eda.trace` | Autonomic trend plot (~35s warmup) |

---

## Three Real Bugs I Hit (and How I Fixed Them)

This is the part I'm proudest of — real engineering issues from testing on real, imperfect hardware:

### 1. My Phone Webcam Crashed SmartSpectra on Linux (`v4l2_camera_source.cc:536`)
When I tried using **Iriun Webcam** (`/dev/video0`) instead of my grainy built-in Lenovo EasyCamera, the SDK threw:
```text
V4L2 camera offers no compatible pixel format (need MJPEG or YUYV) on /dev/video0; advertised: [YU12]
Error: SmartSpectra input is unavailable.
```
**Fix:** Both `SpectraService` (Electron) and `SpectraWorker` (C++/Qt6) now probe Linux V4L2 formats with `v4l2-ctl`. When a virtual camera only exposes `YU12`, FocusPulse **automatically bridges it in-memory through `ffmpeg` (`yuyv422`, aspect-preserved `640×360`) into `useCustomInput()` / `smartspectra_session_send_frame()`** — zero `sudo`, zero extra loopback setup, zero disk writes. Tested live on `/dev/video0`: **31 fps steady, 0 SDK errors**.

### 2. Electron Felt Heavy on Legacy Hardware (Ivy Bridge i3-3110M, No AVX2)
To test whether SmartSpectra really runs smoothly on older machines, I built on an **Intel Core i3-3110M (15 GiB RAM, Kali Linux, AVX / no AVX2)**. SmartSpectra ran cleanly with zero illegal-instruction crashes — so I went one step further and wrote a **pure C++20 + Qt 6** edition that loads `libsmartspectra_capi.so` directly with `dlopen()` and parses metrics using a tiny **~200-line zero-dependency protobuf wire decoder** (no `protoc` or `libprotobuf` required). Result: a **`372 KB` native binary** with instant startup and silky `QPainter` waveforms.

### 3. The "Shallow" Test That Caught Calibration Poisoning
While testing **FocusPulse Android v1.1.0** on my phone, I casually sang along to *"Shallow"* during the session. Here's the exact JSON exported straight from the phone:

```json
{
  "durationSec": 92,
  "comfortScore": 100,
  "resetsTaken": 0,
  "eyeRestsTaken": 0,
  "totalBlinks": 5,
  "baselineBreath": 26.1,
  "baselinePulse": 90.8,
  "events": [
    { "timestamp": 1798282917088, "kind": "baseline", "message": "Personal baseline locked" },
    { "timestamp": 1798282932738, "kind": "eye-nudge", "message": "20-20-20 eye rest suggested" }
  ]
}
```

The good news: **`Speaking · paused` triggered on every single vocal phrase**, waveforms stayed super smooth (`Pulse 69–100 bpm`, `PRQ 2.18–7.71`), and the **20-20-20 Eye-Strain Guard fired cleanly** when blinks dropped from `5 → 0 /min`.

The bug it exposed: because I was singing and swaying during the first 30 seconds, the app locked **`26.1 rpm / 90.8 bpm`** as my "calm baseline" — keeping `Comfort` stuck at `100`! Meanwhile, the validation badge truncated `EXCESSIVE_MOVEMENT` to `EXCESSIVE`, and the nudge banner had no Dismiss (`✕`) button.

**Fix shipped in Android `v1.2.0`:**
- **Clean Calibration Guard:** pauses baseline sample collection whenever `talkingActive == true` or `validationStatus != OK`, and logs the locked baseline values directly into the event timeline.
- **Human-readable coaching chips** (`Hold still`, `Show chest`, `Center`, `Too dark`) localized in **EN / ID**.
- **Dismiss (`✕`) button** on nudge banners + color-coded waveform legend (`● Pulse  ● Chest  ● Abdomen`).

### Follow-Up Calm Session Verification (8m 54s Real Run on Android)

Running a second, calm **534-second (8m 54s)** session on the phone proved how dramatically clean calibration changes the experience — dynamic comfort scoring, realistic resting breathing baseline, **103 counted blinks** (~11.6/min), a completed **37s guided breathing reset**, and exact **180.0-second cooldown enforcement** between nudges:

| Metric | Test 1: Singing *"Shallow"* (92s) | Test 2: Calm Session (534s / 8m 54s) |
| :--- | :---: | :---: |
| **Baseline Breathing** | `26.1 rpm` *(poisoned by singing)* | **`17.5 rpm`** *(realistic resting)* |
| **Baseline Pulse** | `90.8 bpm` | `93.3 bpm` |
| **Comfort Score** | `100` *(stuck)* | **`89`** *(dynamic)* |
| **Total Blinks** | `5` *(~3.3/min → fired `eye-nudge`)* | **`103`** *(~11.6/min)* |
| **Guided Resets Completed** | `0` | **`1`** *(37s breathing reset)* |
| **Breathing Nudges** | `0` | **`3`** *(exact **180.0s** cooldown between #1 and #2!)* |

```json
{
  "durationSec": 534,
  "comfortScore": 89,
  "resetsTaken": 1,
  "eyeRestsTaken": 0,
  "totalBlinks": 103,
  "baselineBreath": 17.5,
  "baselinePulse": 93.3,
  "events": [
    { "timestamp": 1798442709206, "kind": "baseline", "message": "Personal baseline locked" },
    { "timestamp": 1798442745615, "kind": "nudge", "message": "Gentle breathing reset suggested" },
    { "timestamp": 1798442925644, "kind": "nudge", "message": "Gentle breathing reset suggested" },
    { "timestamp": 1798443180270, "kind": "reset", "message": "Completed guided breathing reset (37s)" },
    { "timestamp": 1798443200730, "kind": "nudge", "message": "Gentle breathing reset suggested" }
  ]
}
```

---

## Consent and Data Handling

| Data Type | Saved to Disk? | Sent to AI / LLM? | Retention & Control |
| :--- | :---: | :---: | :--- |
| Raw camera frames | **No** | **No** | Transient in RAM only; preview stops immediately in **Privacy View** |
| Derived vitals & sparklines | **No** | **No** | In-memory session buffers only; wiped instantly on **Stop & Clear (`Esc`)** / **Wipe & Return** |
| Session JSON / CSV | **Only on manual Export / Share** | **No** | User-controlled local file or Android share sheet |
| SmartSpectra SDK Telemetry | — | — | **OFF by default on Desktop (`disableTelemetry: true`)**, explicit opt-in checkbox on Consent Gate |
| API Key | Local `.env` / Android `SharedPreferences` | **No** | Never bundled in CI installers (`!.env`, `allowBackup="false"` on Android) |

---

## Accessibility & Localization

- **Bilingual UI (`EN | ID`, default `EN`)** across Electron, C++/Qt6 Native, and Android Kotlin — instant toggle without dropping an active session.
- **Privacy View Orb**, **high-contrast Dark & Light themes**, **reduced motion support**, **ARIA live regions** (Electron), **optional gentle audio chimes**, and **subtle haptic vibration nudges** (Android).
- **Keyboard shortcuts (Desktop):** `B` opens the Reset Pacer, `Esc` immediately stops capture and opens the Zero-Retention Summary.

---

*Built with care by [@mosyan](https://github.com/mosyan) — if you're building human-sensing apps on older Linux laptops or Android phones, hope the `ffmpeg` YU12 bridge and C API notes save you an evening!*
