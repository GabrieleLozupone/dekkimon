import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import "SpatialNav.js" as Nav
import "Theme.js" as T

Button {
    id: control
    topInset: 0
    bottomInset: 0
    leftPadding: 30
    rightPadding: 30
    topPadding: 12
    bottomPadding: 12
    font.pixelSize: 20
    font.weight: Font.Medium
    Material.foreground: enabled ? (activeFocus || highlighted ? T.pillFocusText : T.text) : T.text3
    // Pill of design/ui-prototype (.pill). Rows and options that reuse this button for its
    // key handling replace the background.
    background: Rectangle {
        implicitHeight: T.pillHeight
        radius: height / 2
        color: control.activeFocus || control.highlighted ? T.pillFocus : control.down ? T.tileFocus : control.hovered ? T.tileHover : T.pill
        border.width: control.activeFocus || control.highlighted ? 0 : 1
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
    property bool firstInFocusChain: false
    property bool lastInFocusChain: false
    property bool sendOutput: false

    Material.background: activeFocus ? Material.accent : undefined

    Component.onDestruction: {
        if (activeFocus) {
            let item = nextItemInFocusChain();
            if (item)
                item.forceActiveFocus(Qt.TabFocusReason);
        }
    }

    Keys.onPressed: (event) => {
        switch (event.key) {
        case Qt.Key_Up:
        case Qt.Key_Down:
        case Qt.Key_Left:
        case Qt.Key_Right:
            if (Nav.handleKey(control, event, true) && !sendOutput)
                event.accepted = true;
            break;
        case Qt.Key_Return:
            if (activeFocus) {
                clicked();
            }
            event.accepted = true;
            break;
        }
    }
}
