import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Controls.Material
import "controls" as C
import "controls/Theme.js" as T
import org.streetpea.chiaking

// Yes / No pop-up in the Portal card style. ✕ activates the focused action, ○ answers No.
Dialog {
    id: dialog
    property alias text: label.text
    property var callback
    property var rejectCallback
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
    onClosed: if(!newDialogOpen) { restoreFocus() }

    onRejected: {
        if(rejectCallback)
        {
            newDialogOpen = true;
            restoreFocus();
            rejectCallback();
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
            spacing: 16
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
        }
    }
}
