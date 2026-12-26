#pragma once

#include <QColor>
#include <QImage>
#include <QPainter>
#include <QPainterPath>
#include <QRadialGradient>
#include <QString>
#include <QWidget>
#include <algorithm>
#include <cmath>
#include <vector>

namespace fp {

class ComfortGaugeWidget : public QWidget {
    Q_OBJECT
public:
    explicit ComfortGaugeWidget(QWidget* parent = nullptr) : QWidget(parent) {
        setMinimumSize(136, 136);
    }

    void setData(bool calibrated, int score, const QString& state, const QString& label) {
        calibrated_ = calibrated;
        score_ = std::clamp(score, 0, 100);
        state_ = state;
        label_ = label;
        update();
    }

protected:
    void paintEvent(QPaintEvent*) override {
        QPainter p(this);
        p.setRenderHint(QPainter::Antialiasing, true);

        const int side = std::min(width(), height());
        const QRectF arcRect((width() - side) / 2.0 + 12, (height() - side) / 2.0 + 12, side - 24, side - 24);

        QPen track(QColor(148, 179, 209, 45), 11, Qt::SolidLine, Qt::RoundCap);
        p.setPen(track);
        p.drawArc(arcRect, 0, 360 * 16);

        QColor fillColor(82, 214, 156); // calm
        if (!calibrated_) fillColor = QColor(69, 211, 200);
        else if (state_ == "elevated") fillColor = QColor(255, 139, 106);
        else if (state_ == "engaged") fillColor = QColor(245, 196, 81);

        const double pct = calibrated_ ? (score_ / 100.0) : 0.25;
        QPen fill(fillColor, 11, Qt::SolidLine, Qt::RoundCap);
        p.setPen(fill);
        p.drawArc(arcRect, 90 * 16, static_cast<int>(-pct * 360.0 * 16));

        p.setPen(palette().windowText().color());
        QFont f = font();
        f.setPointSize(24);
        f.setBold(true);
        p.setFont(f);
        p.drawText(arcRect.adjusted(0, -10, 0, -10), Qt::AlignCenter,
                   calibrated_ ? QString::number(score_) : "—");

        f.setPointSize(9);
        f.setBold(false);
        p.setFont(f);
        p.setPen(QColor(147, 167, 190));
        p.drawText(arcRect.adjusted(0, 26, 0, 26), Qt::AlignCenter, label_);
    }

private:
    bool calibrated_ = false;
    int score_ = 100;
    QString state_ = "calibrating";
    QString label_ = "Comfort";
};

class WaveformWidget : public QWidget {
    Q_OBJECT
public:
    struct Series {
        std::vector<double> values;
        QColor color;
        qreal width = 2.1;
    };

    explicit WaveformWidget(QWidget* parent = nullptr) : QWidget(parent) {
        setMinimumHeight(88);
    }

    void setSeries(const std::vector<Series>& series) {
        series_ = series;
        update();
    }

    void clear() {
        series_.clear();
        update();
    }

protected:
    void paintEvent(QPaintEvent*) override {
        QPainter p(this);
        p.setRenderHint(QPainter::Antialiasing, true);
        p.fillRect(rect(), QColor(12, 18, 28, 120));

        // subtle horizontal baseline grid
        p.setPen(QPen(QColor(148, 179, 209, 26), 1));
        p.drawLine(0, height() / 2, width(), height() / 2);
        p.drawLine(0, height() / 4, width(), height() / 4);
        p.drawLine(0, (height() * 3) / 4, width(), (height() * 3) / 4);

        double minV = 1e9, maxV = -1e9;
        bool hasAny = false;
        for (const auto& s : series_) {
            for (double v : s.values) {
                minV = std::min(minV, v);
                maxV = std::max(maxV, v);
                hasAny = true;
            }
        }
        if (!hasAny) return;
        const double span = std::max(0.0001, maxV - minV);

        for (const auto& s : series_) {
            if (s.values.size() < 2) continue;
            QPainterPath path;
            const double n = static_cast<double>(s.values.size() - 1);
            for (size_t i = 0; i < s.values.size(); ++i) {
                double x = (static_cast<double>(i) / n) * (width() - 8) + 4;
                double y = height() - 10 - ((s.values[i] - minV) / span) * (height() - 20);
                if (i == 0) path.moveTo(x, y);
                else path.lineTo(x, y);
            }
            p.setPen(QPen(s.color, s.width, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
            p.drawPath(path);
        }
    }

private:
    std::vector<Series> series_;
};

class BalanceBarWidget : public QWidget {
    Q_OBJECT
public:
    explicit BalanceBarWidget(QWidget* parent = nullptr) : QWidget(parent) {
        setFixedHeight(14);
    }
    void setRatio(int pct) {
        pct_ = std::clamp(pct, 0, 100);
        update();
    }

protected:
    void paintEvent(QPaintEvent*) override {
        QPainter p(this);
        p.setRenderHint(QPainter::Antialiasing, true);
        QLinearGradient grad(0, 0, width(), 0);
        grad.setColorAt(0.0, QColor(69, 211, 200));
        grad.setColorAt(1.0, QColor(126, 151, 255));
        p.setPen(Qt::NoPen);
        p.setBrush(grad);
        p.drawRoundedRect(rect().adjusted(0, 3, 0, -3), 4, 4);

        const double x = (pct_ / 100.0) * (width() - 8) + 4;
        p.setBrush(Qt::white);
        p.drawRoundedRect(QRectF(x - 3, 0, 6, height()), 3, 3);
    }

private:
    int pct_ = 50;
};

class BreathOrbWidget : public QWidget {
    Q_OBJECT
public:
    explicit BreathOrbWidget(QWidget* parent = nullptr) : QWidget(parent) {
        setMinimumSize(240, 240);
    }

    void setState(double scale, const QString& phase, const QString& countText) {
        scale_ = std::clamp(scale, 0.55, 1.0);
        phase_ = phase;
        countText_ = countText;
        update();
    }

protected:
    void paintEvent(QPaintEvent*) override {
        QPainter p(this);
        p.setRenderHint(QPainter::Antialiasing, true);

        const QPointF c(width() / 2.0, height() / 2.0);
        const double maxR = std::min(width(), height()) * 0.44;
        const double r = maxR * scale_;

        // outer halo
        QRadialGradient halo(c, maxR * 1.12);
        halo.setColorAt(0.0, QColor(69, 211, 200, 95));
        halo.setColorAt(0.65, QColor(126, 151, 255, 35));
        halo.setColorAt(1.0, QColor(126, 151, 255, 0));
        p.setPen(Qt::NoPen);
        p.setBrush(halo);
        p.drawEllipse(c, maxR * 1.12, maxR * 1.12);

        // core orb
        QRadialGradient orb(QPointF(c.x() - r * 0.25, c.y() - r * 0.25), r * 1.25);
        orb.setColorAt(0.0, QColor(200, 255, 250));
        orb.setColorAt(0.45, QColor(69, 211, 200));
        orb.setColorAt(1.0, QColor(56, 86, 194));
        p.setBrush(orb);
        p.drawEllipse(c, r, r);

        p.setPen(QColor(5, 24, 24));
        QFont f = font();
        f.setPointSize(13);
        f.setBold(true);
        p.setFont(f);
        p.drawText(QRectF(c.x() - r, c.y() - 28, r * 2, 26), Qt::AlignCenter, phase_);

        f.setPointSize(24);
        p.setFont(f);
        p.drawText(QRectF(c.x() - r, c.y() - 2, r * 2, 34), Qt::AlignCenter, countText_);
    }

private:
    double scale_ = 0.68;
    QString phase_ = "Ready";
    QString countText_ = "●";
};

class PreviewWidget : public QWidget {
    Q_OBJECT
public:
    explicit PreviewWidget(QWidget* parent = nullptr) : QWidget(parent) {
        setMinimumSize(280, 190);
    }

    void setFrame(const QImage& img) {
        frame_ = img;
        update();
    }

    void setPrivacy(bool on, const QString& text) {
        privacy_ = on;
        privacyText_ = text;
        if (on) frame_ = QImage();
        update();
    }

    void clear() {
        frame_ = QImage();
        update();
    }

protected:
    void paintEvent(QPaintEvent*) override {
        QPainter p(this);
        p.setRenderHint(QPainter::Antialiasing, true);
        p.fillRect(rect(), QColor(9, 14, 22));

        if (privacy_) {
            const QPointF c(width() / 2.0, height() / 2.0 - 12);
            QRadialGradient orb(c, 42);
            orb.setColorAt(0.0, QColor(94, 240, 228, 220));
            orb.setColorAt(1.0, QColor(126, 151, 255, 20));
            p.setPen(Qt::NoPen);
            p.setBrush(orb);
            p.drawEllipse(c, 36, 36);
            p.setPen(QColor(190, 210, 228));
            p.drawText(rect().adjusted(16, 48, -16, -8), Qt::AlignCenter | Qt::TextWordWrap, privacyText_);
            return;
        }

        if (!frame_.isNull()) {
            const QImage scaled = frame_.scaled(size(), Qt::KeepAspectRatio, Qt::SmoothTransformation);
            const int x = (width() - scaled.width()) / 2;
            const int y = (height() - scaled.height()) / 2;
            p.drawImage(x, y, scaled);
        }

        // subtle face/chest framing guide
        p.setPen(QPen(QColor(69, 211, 200, 95), 1.5, Qt::DashLine));
        const double gw = width() * 0.42;
        const double gh = height() * 0.68;
        p.drawRoundedRect(QRectF((width() - gw) / 2.0, (height() - gh) / 2.0, gw, gh), gw / 2.0, gw / 2.0);
    }

private:
    QImage frame_;
    bool privacy_ = false;
    QString privacyText_;
};

} // namespace fp
