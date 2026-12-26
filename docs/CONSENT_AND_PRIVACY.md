# Consent, Privacy, and Data Handling — FocusPulse

> **Non-Medical Disclaimer:** FocusPulse is designed strictly for everyday focus comfort, breathing pacing, and wellbeing awareness. It is **not** a medical device and does **not** perform diagnosis, treatment, or clinical decision-making.

---

## 1. Explicit Camera Consent

- FocusPulse **never** opens your webcam at launch.
- On startup, users must read and explicitly accept the **Camera & Data Notice** before clicking **Start Session**.
- Camera access is strictly opt-in, visible (via an active status indicator and optional local preview), and revocable immediately at any moment by clicking **Stop & Clear** or pressing **`Esc`**.
- Covert or non-consensual monitoring is strictly prohibited by design.

## 2. How Video & Signals Are Processed

- **On-device video processing:** Camera frames are passed directly to the Presage **SmartSpectra SDK** (`@smartspectra/node-sdk`) on your local machine to derive numeric physiological signals (pulse rate, breathing rate, and HRV when available) plus signal-quality warnings (e.g., lighting or motion).
- **No video recording or upload:** FocusPulse never records, saves to disk, or uploads raw video frames or images.
- **No background AI / LLM services:** FocusPulse does **not** send your camera frames or physiological readings to any third-party AI/LLM API.

## 3. Storage, Retention, Sharing, and Deletion

| Data Category | Stored on Disk? | Shared with Third Parties? | Retention | How to Delete |
| :--- | :---: | :---: | :--- | :--- |
| Raw camera frames | **No** (never saved) | **No** | Transient in memory only during active frame processing | Instant on `Stop & Clear` or `Esc` |
| Derived live signals (pulse, breathing, HRV) | **No** (in-memory ring buffer only) | **No** | Current session only (max 60 points for sparkline) | Instant via **Stop & Clear** or **Wipe Session Now** |
| Session summary JSON | **Only if you click Export** | **No** | Controlled locally by the user | Delete the exported `.json` file manually |
| SmartSpectra API key | Local `.env` (git-ignored) | Sent to Presage solely for SDK auth/credit verification | Until removed by user | Delete `.env` |

## 4. SmartSpectra SDK Telemetry Disclosure

Per Presage's official **Telemetry and Privacy** documentation:
- Upstream SmartSpectra SDK telemetry is **enabled by default** inside the SDK itself. When enabled, it transmits aggregate measurement-session summaries (SDK version, OS/CPU architecture, source kind, frame throughput, timing milestones, quality warning counts, coarse error codes) and device-readiness diagnostic reports (which may include technical error messages) over the same TLS-pinned channel used for API authentication.
- **FocusPulse overrides this default to OFF (`enableTelemetry: false`)** unless you explicitly opt in using the toggle on the Consent Screen before starting a session.
- Read Presage's official telemetry & privacy details at: https://github.com/Presage-Security/SmartSpectra (Telemetry and Privacy docs) and https://physiology.presagetech.com.

## 5. Accessibility & Respectful Design

- Neutral, non-judgmental copy (*Settled / Engaged / Elevated* relative to your **own** session baseline).
- High-contrast dark & light modes (WCAG AA+).
- Keyboard-first controls (`Space` pause/resume, `B` breathing pacer, `Esc` emergency stop & clear).
- Reduced-motion toggle respecting `prefers-reduced-motion`.
- **Privacy View toggle** hides the local camera preview while displaying only calm numeric cards and the breathing orb.
