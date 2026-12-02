import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Controls.Material
import "controls" as C
import "controls/Theme.js" as T
import org.streetpea.chiaking

// Portal-style message card with one button. With `captureKeys`, the next key released is
// reported through keyCaptured() instead of operating the button (key-mapping capture); the
// button then only responds to touch/mouse. Focus returns to where it was when closed.
Dialog {
    id: dialog
    property alias text: label.text
    property string buttonText: qsTr("Close")
    property bool captureKeys: false
    property Item restoreFocusItem
    property bool spatialNavScope: true
    signal keyCaptured(int key)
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
    onAboutToShow: if (!restoreFocusItem && Window.window) restoreFocusItem = Window.window.activeFocusItem
    onOpened: (captureKeys ? capture : button).forceActiveFocus(Qt.TabFocusReason)
    onClosed: {
        if (restoreFocusItem)
            restoreFocusItem.forceActiveFocus(Qt.TabFocusReason);
        restoreFocusItem = null;
    }

    ColumnLayout {
        width: parent.width
        spacing: 26

        Label {
            id: label
            Layout.fillWidth: true
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.WordWrap
            font.pixelSize: 20
            lineHeight: 1.3
            color: T.text2
        }

        // Key capture target (only focused in captureKeys mode).
        Item {
            id: capture
            Layout.preferredHeight: 0
            Keys.onReleased: event => {
                if (event.isAutoRepeat) return;
                event.accepted = true;
                dialog.keyCaptured(event.key);
            }
            Keys.onPressed: event => event.accepted = true
        }

        C.DialogButton {
            id: button
            Layout.alignment: Qt.AlignHCenter
            text: dialog.buttonText
            glyph: "moon"
            onClicked: dialog.close()
            Keys.onEscapePressed: dialog.close()
            Keys.onNoPressed: dialog.close()
        }
    }
}
