---
title: "FocusPulse: A Consent-First, Calm Coding & Breathing Break Guard Built with Presage SmartSpectra"
published: false
tags: devchallenge, presagechallenge, electron, accessibility
---

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

**FocusPulse** is an opt-in, privacy-first desktop wellbeing companion for developers, students, and anyone who spends long hours in front of a screen and forgets to breathe steadily or take micro-breaks.

Built with **Electron + Node.js 22 + `@smartspectra/node-sdk@3.5.0`**, it reads live contactless physiological cues through a standard webcam (no wearables!) and gently helps you notice when your breathing or pulse drifts above your **own** personal session baseline — then guides you through a live **60-second Calm Reset breathing pacer**.

Key features across the **4-tab FocusPulse Studio**:
- **Explicit Consent & Setup Gate** before the camera ever turns on (selectable signal bundles, sensitivity preset, camera picker, and default-OFF SDK telemetry toggle)
- **Overview Tab:** Animated **Focus Comfort Ring** (`0–100` vs. your own baseline), 4 KPI cards (breathing rate, pulse, HRV RMSSD, blink rate), **Dual Respiratory Waveform** (Chest vs. Abdomen + balance %), **Arterial Pulse PPG-like Waveform** (+ PRQ), and toggleable **Privacy View** orb
- **Signals Lab Tab:** Full HRV suite (`RMSSD`, `SDNN`, `Mean NN`, `Baevsky Index`, `PRQ`), **EDA Proxy Trace** (~35s warmup), live **Facial Expression** confidence bars, and 40-sample history sparklines
- **Reset Pacer Tab (`B`):** 4 selectable rituals (**4-4-6 Exhale**, **4-7-8 Deep**, **Box 4-4-4-4**, and **20-20-20 Eye Rest**) with live Before vs. After Reset deltas and optional gentle Web Audio chimes
- **Settings & Log Tab:** Live sensitivity presets, drift sliders, focus block countdown, **Eye-Strain Guard** (low-blink nudge), **Meeting-Safe Mode** (pauses nudges while speaking!), in-memory session timeline, and anonymized **JSON / CSV export**
- **Zero-retention Summary:** One-click **Stop & Clear (`Esc`)** halts capture and wipes all RAM state instantly

---

## Demo

> 🎥 **[INSERT 60–90s DEMO VIDEO LINK / EMBED HERE]**
>
> *Recommended recording flow:*
> 1. Show Consent Gate (camera OFF, telemetry toggle OFF by default, select camera)
> 2. Check consent → click **Start Focus Session** → show live SmartSpectra signals & positioning guide updating
> 3. Toggle **Privacy View** (preview hides cleanly while live sensing continues)
> 4. Press **`B`** to launch the **60s Breathing Pacer** and show live breathing/pulse readouts
> 5. Press **`Esc`** → show Session Summary → click **Wipe Session & Return**

---

## Code

**Public GitHub Repository:** https://github.com/mosyan/FocusPulse-presagetech

### Setup Instructions

```bash
git clone https://github.com/mosyan/FocusPulse-presagetech.git
cd FocusPulse-presagetech
cp .env.example .env
# Add your PRESAGE_API_KEY in .env
npm install
npm run smoke-sdk   # Verifies @smartspectra/node-sdk native runtime & webcam
npm test            # Runs BaselineEngine unit tests (4/4 PASS)
npm start           # Launches FocusPulse
```

---

## How It Responds to Human Signals

FocusPulse requests all four authorized SmartSpectra SDK 3.5.0 bundles (`breathingMetrics`, `cardioMetrics`, plus opt-in `faceMetrics` and `edaMetrics`) inside a hardened Electron **main process** (`src/main/spectraService.js`), keeping `PRESAGE_API_KEY` completely isolated from the renderer:

1. **Breathing Rate & Dual Traces (`breathing.rate`, `upperTrace`, `lowerTrace`):** Drives the overlaid chest-vs-abdomen waveform, live abdomen-share balance meter, personal baseline calibration, and breathing pacer Before/After delta.
2. **Pulse, PPG Wave & HRV Suite (`cardio.pulseRate`, `arterialPressureTrace`, `pulseRespirationQuotient`, `hrv`):** Displays the live pulse waveform, PRQ ratio, and full HRV metrics (`RMSSD`, `SDNN`, `Mean NN`, `Baevsky Index`) alongside relative comfort states (*Settled / Engaged / Elevated*).
3. **Face Cues (`face.blinking`, `face.talking`, `face.expression`):** Rising-edge blink detection computes live blinks/min to power the **20-20-20 Eye-Strain Guard**; talking detection powers **Meeting-Safe Mode** (pauses break nudges while you're speaking on a call); expression confidence scores appear neutrally in **Signals Lab**.
4. **EDA Proxy (`eda.trace`):** Shown in Signals Lab with an honest ~35-second warmup indicator.
5. **Live Signal Quality (`validationStatus` + FPS) & Local Preview (`videoOutput`):** Surfaces SDK hints honestly (*"Hold still"*, *"Place more of the chest in view"*, *"Too dark"*) with ~10 fps throttled preview (tested natively on an Intel Core i3-3110M Ivy Bridge CPU with no AVX2!) that drops frames completely when **Privacy View** is enabled.

---

## Prize Categories

Entering **Best Accessibility or Wellbeing Use** *(+ Overall Human-Sensing App)*.

- **Who it's for:** Developers, students, neurodivergent/focus-intensive workers, and remote knowledge workers who lose track of physical tension during deep screen sessions.
- **Need it addresses:** Most break timers are blind countdowns (Pomodoro alarms that interrupt deep flow even when you're relaxed, or stay silent when your breathing turns shallow). FocusPulse adapts gently to your **own** live signals instead.
- **Accessible & respectful design:**
  - Neutral, non-clinical language (*Settled / Engaged / Elevated* — never "stressed" alarms or medical judgments)
  - High-contrast **dark & light themes** (WCAG AA+)
  - **Reduced-motion toggle** respecting OS `prefers-reduced-motion`
  - **Optional Web Audio chimes** for low-vision/eyes-closed breathing pacing
  - **Keyboard-first control:** `Esc` immediately stops camera & wipes memory, `B` opens the breathing pacer
  - **Privacy View toggle** hides the webcam feed completely for users who feel uncomfortable seeing themselves on screen

---

## Consent and Data Handling

> **Non-Medical Disclaimer:** FocusPulse is strictly for everyday focus comfort, breathing pacing, and wellbeing awareness. It is **not** a medical device and makes **no** diagnosis, treatment, or clinical claims.

- **Explicit Camera Consent:** The camera never starts on launch. Users must read and explicitly check the consent box on the initial screen before clicking **Start Focus Session**. Capture is always indicated visually (`● LIVE`) and can be terminated instantaneously via **Stop & Clear** or **`Esc`**.
- **Storage & Retention:** Raw video frames are processed on-device only and are **never** recorded, written to disk, or uploaded. Derived numbers live strictly in RAM (max 60 points for the sparkline) for the active session and are erased immediately when clicking **Stop & Clear** / **Wipe Session & Return**. A summary `.json` file is written locally **only** if the user explicitly clicks **Export Anonymized JSON**.
- **Sharing & Third-Party AI Services:** FocusPulse does **not** share your signals with any third party and uses **zero** background AI/LLM APIs.
- **SmartSpectra SDK Telemetry:** Per Presage's Telemetry and Privacy documentation, upstream SmartSpectra SDK telemetry is enabled by default and sends aggregate session/device readiness diagnostics (no raw video or vitals) over TLS. **FocusPulse overrides this default to OFF (`enableTelemetry: false`)**, and exposes an explicit opt-in checkbox on the consent screen so users stay in complete control.
- **Full Disclosure:** See [`docs/CONSENT_AND_PRIVACY.md`](https://github.com/mosyan/FocusPulse-presagetech/blob/main/docs/CONSENT_AND_PRIVACY.md).
