#include "updater.h"
#include "settings.h"

#include <QCoreApplication>
#include <QCryptographicHash>
#include <QDebug>
#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QNetworkAccessManager>
#include <QNetworkReply>
#include <QNetworkRequest>
#include <QProcess>
#include <QRegularExpression>

static const QString kRepo = QStringLiteral("GabrieleLozupone/dekkimon");
static const QString kPackage = QStringLiteral("dekkimon-steamdeck.tar.gz");
static const QString kInstaller = QStringLiteral("dekkimon-install.sh");
static const QString kSums = QStringLiteral("SHA256SUMS");

Updater::Updater(Settings *settings, QObject *parent)
    : QObject(parent)
    , settings(settings)
    , network(new QNetworkAccessManager(this))
{
    // Aborts a request when no data arrives for this long (not a limit on the whole download).
    network->setTransferTimeout(30000);
#ifdef Q_OS_LINUX
    const QString launcher = qEnvironmentVariable("DEKKIMON_LAUNCHER");
    if (!launcher.isEmpty()) {
        const QDir dir = QFileInfo(launcher).absoluteDir();
        if (dir.exists(kInstaller) && dir.exists(QStringLiteral("VERSION")))
            app_dir = dir.absolutePath();
    }
#endif
}

QString Updater::currentVersion() const
{
    return QStringLiteral(DEKKIMON_VERSION);
}

QString Updater::stagingDir() const
{
    return app_dir + QStringLiteral("/cache/update");
}

void Updater::setState(State s, const QString &error)
{
    state_ = s;
    error_ = error;
    emit stateChanged();
}

void Updater::fail(const QString &message)
{
    qWarning().noquote() << "Updater:" << message;
    setState(Failed, message);
}

static QNetworkRequest makeRequest(const QUrl &url, const QString &version)
{
    QNetworkRequest req(url);
    req.setHeader(QNetworkRequest::UserAgentHeader, QStringLiteral("Dekkimon/%1").arg(version));
    return req;
}

void Updater::check(bool manual)
{
    if (!supported())
        return;
    if (state_ == Checking || state_ == Downloading || state_ == Installing || state_ == Ready) {
        // Already busy or done: just let the user see where it is.
        if (manual && !interactive_) {
            interactive_ = true;
            emit stateChanged();
        }
        return;
    }
    interactive_ = manual;
    setState(Checking);

    QNetworkRequest req = makeRequest(
        QUrl(QStringLiteral("https://api.github.com/repos/%1/releases/latest").arg(kRepo)), currentVersion());
    req.setRawHeader("Accept", "application/vnd.github+json");
    QNetworkReply *r = network->get(req);
    connect(r, &QNetworkReply::finished, this, [this, r]() {
        r->deleteLater();
        if (r->error() != QNetworkReply::NoError) {
            qWarning().noquote() << "Updater: release check failed:" << r->errorString();
            fail(tr("Couldn't check for updates. Check your internet connection and try again."));
            return;
        }
        const QJsonObject rel = QJsonDocument::fromJson(r->readAll()).object();
        QString tag = rel.value(QStringLiteral("tag_name")).toString();
        if (tag.isEmpty()) {
            fail(tr("Couldn't check for updates: GitHub sent an unexpected answer."));
            return;
        }
        latest_version = tag.startsWith(QLatin1Char('v')) ? tag.mid(1) : tag;
        notes_ = plainNotes(rel.value(QStringLiteral("body")).toString());

        sums_url.clear();
        assets.clear();
        Asset package;
        for (const QJsonValue &v : rel.value(QStringLiteral("assets")).toArray()) {
            const QJsonObject a = v.toObject();
            const QString name = a.value(QStringLiteral("name")).toString();
            const QString url = a.value(QStringLiteral("browser_download_url")).toString();
            if (name == kSums)
                sums_url = url;
            else if (name == kInstaller)
                assets.append({name, url});
            else if (name == kPackage)
                package = {name, url};
        }
        // The package goes last, so the progress bar follows the one big download.
        if (!package.url.isEmpty())
            assets.append(package);

        if (compareVersions(latest_version, currentVersion()) <= 0) {
            setState(UpToDate);
            return;
        }
        if (sums_url.isEmpty() || assets.size() != 2) {
            fail(tr("Dekkimon %1 is out, but its download isn't ready yet. Try again later.").arg(latest_version));
            return;
        }
        if (!interactive_ && settings->GetSkippedUpdate() == latest_version) {
            setState(Idle);
            return;
        }
        setState(Available);
    });
}

void Updater::install()
{
    if (state_ != Available)
        return;
    QDir(stagingDir()).removeRecursively();
    if (!QDir().mkpath(stagingDir())) {
        fail(tr("Couldn't create %1.").arg(stagingDir()));
        return;
    }
    progress_ = 0.0;
    emit progressChanged();
    setState(Downloading);
    download(-1);
}

// index -1 = SHA256SUMS, then each entry of `assets`.
void Updater::download(int index)
{
    const QString name = index < 0 ? kSums : assets[index].name;
    const QString url = index < 0 ? sums_url : assets[index].url;
    out_file = new QFile(QDir(stagingDir()).filePath(name), this);
    if (!out_file->open(QIODevice::WriteOnly | QIODevice::Truncate)) {
        const QString err = out_file->errorString();
        out_file->deleteLater();
        out_file = nullptr;
        fail(tr("Couldn't save the update: %1").arg(err));
        return;
    }

    QNetworkReply *r = network->get(makeRequest(QUrl(url), currentVersion()));
    reply = r;
    connect(r, &QNetworkReply::readyRead, this, [this, r]() {
        if (out_file)
            out_file->write(r->readAll());
    });
    if (name == kPackage) {
        connect(r, &QNetworkReply::downloadProgress, this, [this](qint64 received, qint64 total) {
            if (total > 0) {
                progress_ = double(received) / double(total);
                emit progressChanged();
            }
        });
    }
    connect(r, &QNetworkReply::finished, this, [this, r, index]() {
        r->deleteLater();
        if (QFile *f = out_file) {
            out_file = nullptr;
            f->write(r->readAll());
            f->close();
            f->deleteLater();
        }
        if (state_ != Downloading)
            return; // cancelled
        if (r->error() != QNetworkReply::NoError) {
            fail(tr("The download failed: %1").arg(r->errorString()));
            return;
        }
        if (index + 1 < assets.size()) {
            download(index + 1);
            return;
        }

        // Every file must match the release's checksum list.
        QFile sums(QDir(stagingDir()).filePath(kSums));
        QHash<QString, QByteArray> expected;
        if (sums.open(QIODevice::ReadOnly)) {
            for (const QByteArray &line : sums.readAll().split('\n')) {
                const QList<QByteArray> parts = line.simplified().split(' ');
                if (parts.size() == 2)
                    expected.insert(QString::fromUtf8(parts[1]).remove(QLatin1Char('*')), parts[0].toLower());
            }
        }
        for (const Asset &a : std::as_const(assets)) {
            QFile f(QDir(stagingDir()).filePath(a.name));
            QCryptographicHash hash(QCryptographicHash::Sha256);
            if (!f.open(QIODevice::ReadOnly) || !hash.addData(&f) || !expected.contains(a.name)
                    || hash.result().toHex() != expected.value(a.name)) {
                fail(tr("The download is damaged (checksum mismatch). Try again."));
                return;
            }
        }
        runInstaller();
    });
}

void Updater::cancel()
{
    if (state_ != Downloading)
        return;
    setState(Available);
    if (reply)
        reply->abort();
}

void Updater::later()
{
    if (state_ == Available || state_ == UpToDate || state_ == Failed)
        setState(Idle);
    interactive_ = false;
}

void Updater::skipVersion()
{
    if (!latest_version.isEmpty())
        settings->SetSkippedUpdate(latest_version);
    later();
}

void Updater::runInstaller()
{
    setState(Installing);
    installer_output.clear();
    installer = new QProcess(this);
    installer->setProcessChannelMode(QProcess::MergedChannels);
    installer->setWorkingDirectory(stagingDir());
    connect(installer, &QProcess::readyRead, this, [this]() {
        const QString text = QString::fromUtf8(installer->readAll());
        installer_output += text;
        qInfo().noquote() << "Updater:" << text.trimmed();
    });
    connect(installer, &QProcess::errorOccurred, this, [this](QProcess::ProcessError err) {
        if (err != QProcess::FailedToStart)
            return;
        installer->deleteLater();
        installer = nullptr;
        fail(tr("Couldn't start the installer."));
    });
    connect(installer, &QProcess::finished, this, [this](int code, QProcess::ExitStatus status) {
        installer_output += QString::fromUtf8(installer->readAll());
        installer->deleteLater();
        installer = nullptr;
        if (status == QProcess::NormalExit && code == 0) {
            QDir(stagingDir()).removeRecursively();
            settings->SetSkippedUpdate(QString());
            setState(Ready);
            return;
        }
        // The installer's own message is the most useful part: its last lines, without colors.
        static const QRegularExpression ansi(QStringLiteral("\x1b\\[[0-9;]*m"));
        QStringList lines = QString(installer_output).remove(ansi).trimmed().split(QLatin1Char('\n'));
        const QString tail = lines.mid(qMax(0, int(lines.size()) - 3)).join(QLatin1Char('\n'));
        fail(tr("The update couldn't be installed.\n\n%1").arg(tail));
    });
    // The new release's installer: it knows how to install that release. --from-app leaves
    // Steam alone and doesn't refuse because the app is running.
    installer->start(QStringLiteral("bash"), {
        QDir(stagingDir()).filePath(kInstaller),
        QStringLiteral("--tarball"), QDir(stagingDir()).filePath(kPackage),
        QStringLiteral("--from-app"),
    });
}

void Updater::restart()
{
    if (state_ != Ready)
        return;
    QCoreApplication::exit(RestartExitCode);
}

int Updater::compareVersions(const QString &a, const QString &b)
{
    auto parts = [](QString v) {
        v = v.trimmed();
        if (v.startsWith(QLatin1Char('v')) || v.startsWith(QLatin1Char('V')))
            v = v.mid(1);
        v = v.section(QLatin1Char('-'), 0, 0);
        QList<int> p;
        for (const QString &s : v.split(QLatin1Char('.')))
            p.append(s.toInt());
        while (p.size() < 3)
            p.append(0);
        return p;
    };
    const QList<int> pa = parts(a), pb = parts(b);
    for (int i = 0; i < qMax(pa.size(), pb.size()); i++) {
        const int x = i < pa.size() ? pa[i] : 0;
        const int y = i < pb.size() ? pb[i] : 0;
        if (x != y)
            return x < y ? -1 : 1;
    }
    return 0;
}

QString Updater::plainNotes(const QString &markdown, int max_chars)
{
    static const QRegularExpression link(QStringLiteral("\\[([^\\]]*)\\]\\([^)]*\\)"));
    QString text = markdown;
    text.replace(QLatin1String("\r\n"), QLatin1String("\n"));
    text.replace(link, QStringLiteral("\\1"));
    text.remove(QLatin1String("**"));
    text.remove(QLatin1Char('`'));

    QStringList out;
    for (QString line : text.split(QLatin1Char('\n'))) {
        line = line.trimmed();
        if (line.startsWith(QLatin1Char('#')))
            line = line.section(QLatin1Char(' '), 1).trimmed();
        else if (line.startsWith(QLatin1String("- ")) || line.startsWith(QLatin1String("* ")))
            line = QStringLiteral("• ") + line.mid(2).trimmed();
        else if (!line.isEmpty() && !out.isEmpty() && !out.last().isEmpty()
                 && out.last().startsWith(QStringLiteral("• ")) && !line.startsWith(QStringLiteral("•"))) {
            out.last() += QLatin1Char(' ') + line; // wrapped continuation of a bullet
            continue;
        }
        if (line.isEmpty() && (out.isEmpty() || out.last().isEmpty()))
            continue;
        out.append(line);
    }
    while (!out.isEmpty() && out.last().isEmpty())
        out.removeLast();
    QString result = out.join(QLatin1Char('\n'));
    if (result.size() > max_chars) {
        int cut = result.lastIndexOf(QLatin1Char('\n'), max_chars);
        if (cut < max_chars / 2)
            cut = max_chars;
        result = result.left(cut).trimmed() + QStringLiteral("\n…");
    }
    return result;
}
