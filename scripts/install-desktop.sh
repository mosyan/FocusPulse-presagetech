#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ICON_ROOT="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor"
APP_MENU_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"

for size in 16 32 48 64 128 256 512; do
  mkdir -p "${ICON_ROOT}/${size}x${size}/apps"
  cp "${APP_DIR}/assets/icons/${size}x${size}.png" "${ICON_ROOT}/${size}x${size}/apps/focuspulse.png"
done

mkdir -p "${ICON_ROOT}/scalable/apps"
cp "${APP_DIR}/assets/focuspulse.svg" "${ICON_ROOT}/scalable/apps/focuspulse.svg"

mkdir -p "${APP_MENU_DIR}"
cat > "${APP_MENU_DIR}/focuspulse.desktop" <<EOF
[Desktop Entry]
Name=FocusPulse
GenericName=Bio-Aware Focus & Breathing Studio
Comment=Calm Coding & Bio-Aware Studio powered by Presage SmartSpectra SDK
Exec=sh -c "cd '${APP_DIR}' && npm start"
Icon=focuspulse
Terminal=false
Type=Application
Categories=Utility;Health;Accessibility;
StartupWMClass=FocusPulse
Keywords=focus;breathing;wellbeing;smartspectra;ergonomics;
EOF

chmod +x "${APP_MENU_DIR}/focuspulse.desktop"

if [ -x "${APP_DIR}/native/build/focuspulse-native" ]; then
  cat > "${APP_MENU_DIR}/focuspulse-native.desktop" <<EOF
[Desktop Entry]
Name=FocusPulse Native
GenericName=Bio-Aware Focus & Breathing Studio (C++ / Qt6)
Comment=100% Native C++20 + Qt6 FocusPulse Studio powered by SmartSpectra C API
Exec=${APP_DIR}/native/build/focuspulse-native
Icon=focuspulse
Terminal=false
Type=Application
Categories=Utility;Health;Accessibility;
StartupWMClass=FocusPulse
Keywords=focus;breathing;wellbeing;smartspectra;native;qt6;
EOF
  chmod +x "${APP_MENU_DIR}/focuspulse-native.desktop"
fi

update-desktop-database "${APP_MENU_DIR}" 2>/dev/null || true
gtk-update-icon-cache -f -t "${ICON_ROOT}" 2>/dev/null || true
echo "FocusPulse desktop menu entry and icons installed!"
