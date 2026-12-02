import QtQuick
import QtQuick.Controls as QQC
import QtQuick.Controls.Material
import "SpatialNav.js" as Nav
import "Theme.js" as T
import "." as C

// Action pill for Portal-style pop-ups. The focused button is white and shows ✕ (pressing ✕
// activates it); other buttons show their own shortcut glyph (e.g. ○ for "No").
QQC.Button {
    id: control
    property string glyph: ""
    readonly property string shownGlyph: activeFocus ? "cross" : glyph
    readonly property string glyphSource: shownGlyph && typeof root !== "undefined" && root.controllerButton
        ? root.controllerButton(shownGlyph) : ""
    topInset: 0
    bottomInset: 0
    implicitHeight: T.pillHeight
    leftPadding: glyphSource ? 20 : 30
    rightPadding: 30
    font.pixelSize: 20
    font.weight: Font.Medium
    focusPolicy: Qt.StrongFocus
    // Pill of design/ui-prototype (.pill): faint tile, white with dark text and a soft halo
    // when focused.
    background: Rectangle {
        radius: height / 2
        color: control.activeFocus ? T.pillFocus : control.down ? T.tileFocus : control.hovered ? T.tileHover : T.pill
        border.width: control.activeFocus ? 0 : 1
        border.color: "#0dffffff"
        opacity: control.enabled ? 1 : 0.5
        Behavior on color { ColorAnimation { duration: T.fast } }
        Rectangle {
            anchors.fill: parent; anchors.margins: -5
            radius: height / 2
            color: "transparent"
            border.width: 5; border.color: "#1fffffff"
            visible: control.activeFocus
        }
    }
    contentItem: Item {
        implicitWidth: contentRow.implicitWidth
        implicitHeight: contentRow.implicitHeight
        Row {
            id: contentRow
            anchors.centerIn: parent
            spacing: 12
            C.Glyph {
                anchors.verticalCenter: parent.verticalCenter
                visible: !!control.glyphSource
                name: control.shownGlyph
                inverted: control.activeFocus
            }
            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: control.text
                font: control.font
                color: control.activeFocus ? T.pillFocusText : T.text
            }
        }
    }
    Keys.onPressed: event => {
        if (event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
            control.clicked();
            event.accepted = true;
        } else if (Nav.handleKey(control, event, true)) {
            event.accepted = true;
        }
    }
}
