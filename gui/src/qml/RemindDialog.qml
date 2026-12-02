import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Controls.Material
import "controls" as C
import "controls/Theme.js" as T

import org.streetpea.chiaking

// Yes / No / Remind me later pop-up in the Portal card style (e.g. "Remote Play via PSN").
Dialog {
    id: dialog
    property alias text: label.text
    property var remotePlay
    property var callback
    property bool newDialogOpen: false
    property Item restoreFocusItem
    property bool spatialNavScope: true
    parent: Overlay.overlay
    width: Math.min(root.width - 80, 720)
    x: Math.round((root.width - width) / 2)
    y: Math.round((root.height - height) / 2)
    modal: true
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
        text: dialog.title
        topPadding: 34; leftPadding: 36; rightPadding: 36; bottomPadding: 4
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Text.WordWrap
        font.pixelSize: 31
        font.weight: Font.Medium
        color: T.text
    }
    onOpened: yesButton.forceActiveFocus(Qt.TabFocusReason)
    onAccepted: {
        newDialogOpen = true;
        restoreFocus();
        callback();
    }
    onRejected: {
        if(dialog.remotePlay)
            Chiaki.settings.remotePlayAsk = false;
        else
            Chiaki.settings.addSteamShortcutAsk = false;
    }
    onClosed: {
        if(newDialogOpen)
            return;
        restoreFocus();
        if(!remotePlay && Chiaki.settings.remotePlayAsk)
        {
            if(!Chiaki.settings.psnRefreshToken || !Chiaki.settings.psnAuthToken || !Chiaki.settings.psnAuthTokenExpiry || !Chiaki.settings.psnAccountId)
                root.showRemindDialog(qsTr("Remote Play via PSN"), qsTr("Sign in to PlayStation Network to register consoles automatically and to play away from home without port forwarding.") + "\n\n" + qsTr("You can do this later in Settings › Remote access."), true, () => root.showPSNTokenDialog(false));
            else
                Chiaki.settings.remotePlayAsk = false;
        }
    }

    function restoreFocus() {
        if (restoreFocusItem)
            restoreFocusItem.forceActiveFocus(Qt.TabFocusReason);
    }

    ColumnLayout {
        width: parent.width
        spacing: 26
        Keys.onEscapePressed: dialog.reject()
        Keys.onNoPressed: dialog.reject()
        Keys.onYesPressed: dialog.close()

        Label {
            id: label
            Layout.fillWidth: true
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.WordWrap
            font.pixelSize: 20
            lineHeight: 1.3
            color: T.text2
        }

        RowLayout {
            Layout.alignment: Qt.AlignHCenter
            spacing: 14
            C.DialogButton {
                id: yesButton
                text: qsTr("Yes")
                glyph: "cross"
                onClicked: dialog.accept()
            }
            C.DialogButton {
                text: qsTr("No")
                glyph: "moon"
                onClicked: dialog.reject()
            }
            C.DialogButton {
                text: qsTr("Remind me later")
                glyph: "pyramid"
                onClicked: dialog.close()
            }
        }
    }
}
