#include "main_window.hpp"
#include "proto_decoder.hpp"

#include <QApplication>
#include <QFile>
#include <QIcon>
#include <QMetaType>
#include <QTextStream>

Q_DECLARE_METATYPE(fp::MetricsSample)

namespace {

QString loadEnvKey() {
    const QString envVal = qEnvironmentVariable("PRESAGE_API_KEY").trimmed();
    if (!envVal.isEmpty()) return envVal;

    const QStringList candidates = {
        FOCUSPULSE_REPO_DIR "/.env",
        ".env",
        "../.env",
    };
    for (const auto& path : candidates) {
        QFile f(path);
        if (!f.open(QIODevice::ReadOnly | QIODevice::Text)) continue;
        QTextStream in(&f);
        while (!in.atEnd()) {
            const QString line = in.readLine().trimmed();
            if (line.startsWith('#') || !line.startsWith("PRESAGE_API_KEY=")) continue;
            QString val = line.mid(16).trimmed();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith('\'') && val.endsWith('\''))) {
                val = val.mid(1, val.size() - 2);
            }
            if (!val.isEmpty()) return val;
        }
    }
    return {};
}

} // namespace

int main(int argc, char* argv[]) {
    QApplication app(argc, argv);
    app.setApplicationName("FocusPulse");
    app.setDesktopFileName("focuspulse-native");
    app.setWindowIcon(QIcon(FOCUSPULSE_REPO_DIR "/assets/icon.png"));

    qRegisterMetaType<fp::MetricsSample>("fp::MetricsSample");

    fp::MainWindow win(loadEnvKey());
    win.show();
    return app.exec();
}
