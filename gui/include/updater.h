#ifndef DEKKIMON_UPDATER_H
#define DEKKIMON_UPDATER_H

#include <QObject>
#include <QPointer>
#include <QString>

class QFile;
class QNetworkAccessManager;
class QNetworkReply;
class QProcess;
class Settings;

// In-app updates for the Steam Deck package.
//
// check() asks GitHub for the latest release. If it is newer than this build, the state goes to
// Available and the home screen offers it. install() downloads the release package and its
// installer, checks both against the release's SHA256SUMS, and runs that (new) installer with
// --from-app: it swaps the app's files in place and leaves Steam alone, so it works in Gaming
// Mode with the app still open. restart() then exits with RestartExitCode; the launcher
// (dekkimon.sh) sees it and starts the new version in the same Steam game session.
//
// Only active when the app was started by the installed launcher (DEKKIMON_LAUNCHER points into
// a folder that also holds dekkimon-install.sh and VERSION). Development builds never update.
class Updater : public QObject
{
    Q_OBJECT
    Q_PROPERTY(bool supported READ supported CONSTANT)
    Q_PROPERTY(State state READ state NOTIFY stateChanged)
    // True when the last check was started by the user (show "up to date" and errors too).
    Q_PROPERTY(bool interactive READ interactive NOTIFY stateChanged)
    Q_PROPERTY(QString currentVersion READ currentVersion CONSTANT)
    Q_PROPERTY(QString latestVersion READ latestVersion NOTIFY stateChanged)
    Q_PROPERTY(QString notes READ notes NOTIFY stateChanged)          // plain text, shortened
    Q_PROPERTY(double progress READ progress NOTIFY progressChanged)  // 0..1 while downloading
    Q_PROPERTY(QString error READ error NOTIFY stateChanged)

public:
    enum State { Idle, Checking, UpToDate, Available, Downloading, Installing, Ready, Failed };
    Q_ENUM(State)

    // dekkimon.sh starts the app again when it exits with this code.
    static constexpr int RestartExitCode = 75;

    Updater(Settings *settings, QObject *parent = nullptr);

    bool supported() const { return !app_dir.isEmpty(); }
    State state() const { return state_; }
    bool interactive() const { return interactive_; }
    QString currentVersion() const;
    QString latestVersion() const { return latest_version; }
    QString notes() const { return notes_; }
    double progress() const { return progress_; }
    QString error() const { return error_; }

    // manual = the user asked (Settings): also report "up to date", errors, and skipped versions.
    Q_INVOKABLE void check(bool manual);
    Q_INVOKABLE void install();
    Q_INVOKABLE void cancel();       // stops a download; back to Available
    Q_INVOKABLE void later();        // dialog dismissed: offer it again next launch
    Q_INVOKABLE void skipVersion();  // don't offer this version automatically again
    Q_INVOKABLE void restart();

    // Exposed for tests. <0 if a is older than b, 0 if equal, >0 if newer. Leading "v" ignored.
    static int compareVersions(const QString &a, const QString &b);
    // Release notes (GitHub Markdown) as short plain text for the dialog.
    static QString plainNotes(const QString &markdown, int max_chars = 700);

signals:
    void stateChanged();
    void progressChanged();

private:
    void setState(State s, const QString &error = QString());
    void fail(const QString &message);
    void download(int index);
    void runInstaller();
    QString stagingDir() const;

    Settings *settings = {};
    QNetworkAccessManager *network = {};
    QPointer<QNetworkReply> reply;
    QFile *out_file = {};
    QProcess *installer = {};
    QString installer_output;

    QString app_dir;
    State state_ = Idle;
    bool interactive_ = false;
    QString latest_version;
    QString notes_;
    double progress_ = 0.0;
    QString error_;

    // Download plan: SHA256SUMS first, then the files it lists.
    struct Asset { QString name; QString url; };
    QList<Asset> assets;
    QString sums_url;
};

#endif // DEKKIMON_UPDATER_H
