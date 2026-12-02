import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Controls.Material

import org.streetpea.chiaking
import "controls" as C
import "controls/Theme.js" as T

// In-app update card, driven by Chiaki.updater (see updater.h). One card for the whole flow:
// offer → download → install → restart. ✕ activates the focused button, ○ is "Later" (or
// Cancel / Close), △ skips this version.
Dialog {
    id: dialog
    readonly property var updater: Chiaki.updater
    readonly property int st: updater.state
    property Item restoreFocusItem
    property bool spatialNavScope: true
    parent: Overlay.overlay
    width: Math.min(root.width - 80, 720)
    x: Math.round((root.width - width) / 2)
    y: Math.round((root.height - height) / 2)
    modal: true
    // Only the buttons close it: the download and install keep going behind it otherwise.
    closePolicy: Popup.NoAutoClose
    padding: 36
    topPadding: 8
    Overlay.modal: C.Backdrop { source: root.contentItem || root }
    background: C.GlassBackground {
        radius: T.rCard
        source: Chiaki.session ? null : (root.contentItem || root)
        sourceRect: Qt.rect(dialog.x, dialog.y, dialog.width, dialog.height)
        tint: T.glassModal
        solidTint: T.glassModalSolid
    }
    header: Label {
        topPadding: 34; leftPadding: 36; rightPadding: 36; bottomPadding: 4
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Text.WordWrap
        font.pixelSize: 31
        font.weight: Font.Medium
        color: T.text
        text: {
            switch (dialog.st) {
            case ChiakiUpdater.Checking: return qsTr("Checking for updates");
            case ChiakiUpdater.UpToDate: return qsTr("Dekkimon is up to date");
            case ChiakiUpdater.Available: return qsTr("Dekkimon %1 is available").arg(dialog.updater.latestVersion);
            case ChiakiUpdater.Downloading: return qsTr("Downloading Dekkimon %1").arg(dialog.updater.latestVersion);
            case ChiakiUpdater.Installing: return qsTr("Installing Dekkimon %1").arg(dialog.updater.latestVersion);
            case ChiakiUpdater.Ready: return qsTr("Dekkimon %1 is installed").arg(dialog.updater.latestVersion);
            case ChiakiUpdater.Failed: return qsTr("Update failed");
            }
            return "";
        }
    }

    function focusFirstButton() {
        for (const b of [primaryButton, secondaryButton, skipButton]) {
            if (b.visible) {
                b.forceActiveFocus(Qt.TabFocusReason);
                return;
            }
        }
    }

    // ○ / Esc: the "back" action of the current state.
    function back() {
        if (secondaryButton.visible)
            secondaryButton.clicked();
    }

    // A Popup has no Window attached property of its own: ask the overlay it is shown on.
    onAboutToShow: if (!restoreFocusItem && parent && parent.Window.window) restoreFocusItem = parent.Window.window.activeFocusItem
    onOpened: focusFirstButton()
    onStChanged: if (opened) Qt.callLater(focusFirstButton)
    onClosed: {
        if (restoreFocusItem)
            restoreFocusItem.forceActiveFocus(Qt.TabFocusReason);
        restoreFocusItem = null;
    }

    ColumnLayout {
        width: parent.width
        spacing: 22
        Keys.onEscapePressed: dialog.back()
        Keys.onNoPressed: dialog.back()
        Keys.onYesPressed: if (skipButton.visible) skipButton.clicked()

        Label {
            Layout.fillWidth: true
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.WordWrap
            font.pixelSize: 20
            lineHeight: 1.3
            color: T.text2
            text: {
                const u = dialog.updater;
                switch (dialog.st) {
                case ChiakiUpdater.Checking: return qsTr("Looking for a new version…");
                case ChiakiUpdater.UpToDate: return qsTr("You have the latest version, %1.").arg(u.currentVersion);
                case ChiakiUpdater.Available: return qsTr("You have %1. The update downloads and installs here, without leaving Gaming Mode.").arg(u.currentVersion);
                case ChiakiUpdater.Downloading: return qsTr("%1%").arg(Math.round(u.progress * 100));
                case ChiakiUpdater.Installing: return qsTr("Almost done…");
                case ChiakiUpdater.Ready: return qsTr("Restart Dekkimon to use the new version. Your consoles and settings stay as they are.");
                case ChiakiUpdater.Failed: return u.error;
                }
                return "";
            }
        }

        BusyIndicator {
            Layout.alignment: Qt.AlignHCenter
            Layout.preferredWidth: 40; Layout.preferredHeight: 40
            readonly property bool busy: dialog.st === ChiakiUpdater.Checking || dialog.st === ChiakiUpdater.Installing
            running: busy
            visible: busy
            Material.accent: "#ffffff"
        }

        // Progress: thin white bar on a faint track (prototype .progress).
        Rectangle {
            Layout.fillWidth: true
            Layout.preferredHeight: 6
            visible: dialog.st === ChiakiUpdater.Downloading
            radius: 3
            color: "#24ffffff"
            Rectangle {
                width: parent.width * Math.max(0, Math.min(1, dialog.updater.progress))
                height: parent.height; radius: 3
                color: "#ffffff"
                Behavior on width { NumberAnimation { duration: 200 } }
            }
        }

        // What's new (the release notes, as plain text).
        Rectangle {
            Layout.fillWidth: true
            Layout.preferredHeight: Math.min(notesLabel.implicitHeight + 36, 220)
            visible: dialog.st === ChiakiUpdater.Available && dialog.updater.notes.length > 0
            radius: 18
            color: "#38000000"
            clip: true
            Label {
                id: notesLabel
                anchors.fill: parent
                anchors.margins: 18
                anchors.leftMargin: 22; anchors.rightMargin: 22
                text: dialog.updater.notes
                textFormat: Text.PlainText
                wrapMode: Text.WordWrap
                elide: Text.ElideRight
                font.pixelSize: 17
                lineHeight: 1.3
                color: T.text2
            }
        }

        RowLayout {
            Layout.alignment: Qt.AlignHCenter
            spacing: 10
            C.DialogButton {
                id: primaryButton
                glyph: "cross"
                visible: text.length > 0
                text: {
                    switch (dialog.st) {
                    case ChiakiUpdater.Available: return qsTr("Update");
                    case ChiakiUpdater.Ready: return qsTr("Restart now");
                    }
                    return "";
                }
                onClicked: {
                    if (dialog.st === ChiakiUpdater.Available)
                        dialog.updater.install();
                    else if (dialog.st === ChiakiUpdater.Ready)
                        dialog.updater.restart();
                }
            }
            C.DialogButton {
                id: secondaryButton
                glyph: "moon"
                visible: text.length > 0
                text: {
                    switch (dialog.st) {
                    case ChiakiUpdater.Available: return qsTr("Later");
                    case ChiakiUpdater.Downloading: return qsTr("Cancel");
                    case ChiakiUpdater.Ready: return qsTr("Later");
                    case ChiakiUpdater.Checking:
                    case ChiakiUpdater.UpToDate:
                    case ChiakiUpdater.Failed: return qsTr("Close");
                    }
                    return ""; // Installing: no way out until the installer is done
                }
                onClicked: {
                    if (dialog.st === ChiakiUpdater.Downloading) {
                        dialog.updater.cancel();
                        return;
                    }
                    dialog.updater.later();
                    dialog.close();
                }
            }
            C.DialogButton {
                id: skipButton
                glyph: "pyramid"
                visible: dialog.st === ChiakiUpdater.Available
                text: qsTr("Skip this version")
                onClicked: {
                    dialog.updater.skipVersion();
                    dialog.close();
                }
            }
        }
    }
}
