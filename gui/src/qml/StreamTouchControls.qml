import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material
import QtQuick.Layouts

import org.streetpea.chiaking

Rectangle {
    id: controls

    property real maxWidth: 320
    property real maxHeight: 400
    property bool available: true
    property bool powerAvailable: true
    property bool expanded: false
    property bool navigatingPower: false
    property bool stopping: false

    Material.theme: Material.Dark
    Material.accent: "#cfe3ff"
    width: Math.min(maxWidth, expanded ? 304 : toggleButton.implicitWidth + 12)
    height: Math.min(maxHeight, body.implicitHeight + 12)
    visible: available && !stopping && (expanded || toggleButton.down || revealTimer.running)
    color: expanded ? "#f20c0e13" : "#c80c0e13"
    border.color: "#565f6d"
    radius: 14

    onAvailableChanged: {
        if (!available) {
            revealTimer.stop();
            expanded = false;
            navigatingPower = false;
            stopping = false;
        }
    }

    Timer {
        id: revealTimer
        interval: 4000
    }

    function revealForTouch() {
        if (available && !stopping)
            revealTimer.restart();
    }

    function stop(sleep) {
        stopping = true;
        expanded = false;
        Chiaki.stopSession(sleep);
    }

    function press(button) {
        Chiaki.sessionPressConsoleButton(button);
    }

    component TouchButton: Button {
        id: button
        Layout.fillWidth: true
        Layout.preferredHeight: 46
        focusPolicy: Qt.NoFocus
        hoverEnabled: false
        font.pixelSize: 16
        topInset: 0
        bottomInset: 0
        background: Rectangle {
            radius: 10
            color: button.down ? "#354867" : "#232a36"
            opacity: button.enabled ? 1 : 0.5
        }
    }

    Flickable {
        anchors.fill: parent
        anchors.margins: 6
        contentHeight: body.implicitHeight
        boundsBehavior: Flickable.StopAtBounds
        interactive: contentHeight > height
        clip: true

        ColumnLayout {
            id: body
            width: parent.width
            spacing: 4

            TouchButton {
                id: toggleButton
                text: controls.expanded ? qsTr("Close console controls") : qsTr("Console")
                icon.source: controls.expanded ? "" : "qrc:/icons/portal/power.svg"
                enabled: !controls.stopping
                onClicked: {
                    controls.expanded = !controls.expanded;
                    controls.navigatingPower = false;
                    controls.revealForTouch();
                }
            }

            TouchButton {
                text: qsTr("Disconnect Remote Play")
                visible: controls.expanded && !controls.navigatingPower
                onClicked: controls.stop(false)
            }

            TouchButton {
                text: qsTr("Put console in rest mode")
                visible: controls.expanded && !controls.navigatingPower
                onClicked: controls.stop(true)
            }

            TouchButton {
                text: qsTr("Open console power menu")
                visible: controls.expanded && !controls.navigatingPower && controls.powerAvailable
                onClicked: {
                    controls.navigatingPower = true;
                    controls.press(Chiaki.ConsoleButton.PS);
                }
            }

            Label {
                Layout.fillWidth: true
                Layout.margins: 8
                visible: controls.expanded && controls.navigatingPower
                text: qsTr("On the PlayStation screen, select Power, then Turn Off or Restart.")
                wrapMode: Text.WordWrap
            }

            GridLayout {
                Layout.fillWidth: true
                visible: controls.expanded && controls.navigatingPower
                columns: 3
                uniformCellWidths: true

                Repeater {
                    model: [
                        { text: qsTr("PS"), name: qsTr("PS button"), button: Chiaki.ConsoleButton.PS },
                        { text: "↑", name: qsTr("Up"), button: Chiaki.ConsoleButton.Up },
                        { text: qsTr("Back"), name: qsTr("Back"), button: Chiaki.ConsoleButton.Back },
                        { text: "←", name: qsTr("Left"), button: Chiaki.ConsoleButton.Left },
                        { text: "↓", name: qsTr("Down"), button: Chiaki.ConsoleButton.Down },
                        { text: "→", name: qsTr("Right"), button: Chiaki.ConsoleButton.Right }
                    ]

                    TouchButton {
                        required property var modelData
                        text: modelData.text
                        Accessible.name: modelData.name
                        onClicked: controls.press(modelData.button)
                    }
                }
            }

            TouchButton {
                text: qsTr("Confirm")
                visible: controls.expanded && controls.navigatingPower
                onClicked: controls.press(Chiaki.ConsoleButton.Confirm)
            }
        }
    }
}
