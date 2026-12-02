import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Controls.Material

import org.streetpea.chiaking
import "controls" as C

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
    width: Math.min(root.width - 80, 680)
    x: Math.round((root.width - width) / 2)
    y: Math.round((root.height - height) / 2)
    modal: true
    // Only the buttons close it: the download and install keep going behind it otherwise.
    closePolicy: Popup.NoAutoClose
    padding: 32
    topPadding: 8
    Overlay.modal: Rectangle { color: "#b3050810" }
    background: Rectangle {
        radius: 26
        color: "#161a22"
        border.width: 1
        border.color: "#2b3140"
    }
    header: Label {
        topPadding: 32; leftPadding: 32; rightPadding: 32; bottomPadding: 6
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Text.WordWrap
        font.pixelSize: 26
        color: "#ffffff"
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
            font.pixelSize: 17
            lineHeight: 1.15
            color: "#c9c5d8"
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
            Material.accent: "#8fb8ff"
        }

        ProgressBar {
            Layout.fillWidth: true
            visible: dialog.st === ChiakiUpdater.Downloading
            from: 0; to: 1
            value: dialog.updater.progress
            Material.accent: "#8fb8ff"
        }

        // What's new (the release notes, as plain text).
        Rectangle {
            Layout.fillWidth: true
            Layout.preferredHeight: Math.min(notesLabel.implicitHeight + 36, 240)
            visible: dialog.st === ChiakiUpdater.Available && dialog.updater.notes.length > 0
            radius: 16
            color: "#0e1117"
            clip: true
            Label {
                id: notesLabel
                anchors.fill: parent
                anchors.margins: 18
                text: dialog.updater.notes
                textFormat: Text.PlainText
                wrapMode: Text.WordWrap
                elide: Text.ElideRight
                font.pixelSize: 15
                lineHeight: 1.12
                color: "#aeb4c6"
            }
        }

        RowLayout {
            Layout.alignment: Qt.AlignHCenter
            spacing: 16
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
