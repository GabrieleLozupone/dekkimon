import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import "SpatialNav.js" as Nav
import "Theme.js" as T

// Slider of design/ui-prototype: thin track, white fill, white knob that grows when focused.
// The row around it draws the focus ring.
Slider {
    id: control
    Material.accent: "#ffffff"
    implicitHeight: 34
    leftPadding: 11; rightPadding: 11
    background: Rectangle {
        x: control.leftPadding
        y: control.topPadding + control.availableHeight / 2 - height / 2
        width: control.availableWidth; height: 5; radius: 3
        color: "#38ffffff"
        Rectangle { width: control.visualPosition * parent.width; height: parent.height; radius: 2; color: "#ffffff" }
    }
    handle: Rectangle {
        x: control.leftPadding + control.visualPosition * control.availableWidth - width / 2
        y: control.topPadding + control.availableHeight / 2 - height / 2
        width: 22; height: 22; radius: 11
        color: "#ffffff"
        scale: control.activeFocus || control.pressed ? 1.25 : 1
        Behavior on scale { NumberAnimation { duration: T.fast } }
    }
    property bool firstInFocusChain: false
    property bool lastInFocusChain: false
    property bool sendOutput: false

    Keys.onPressed: (event) => {
        switch (event.key) {
        case Qt.Key_Up:
        case Qt.Key_Down:
        case Qt.Key_Left:
        case Qt.Key_Right:
            if (Nav.handleKey(control, event, false) && !sendOutput)
                event.accepted = true;
            break;
        }
    }
}
