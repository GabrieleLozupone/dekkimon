import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Material

import org.streetpea.chiaking
import "controls" as C
import "controls/Theme.js" as T

Rectangle {
    id: view
    property bool allowClose: false
    property bool textVisible: false
    color: "#080812"
    PortalGlobe {
        anchors.fill: parent
        connecting: true
    }

    function stop() {
        if (!allowClose)
            return;
        Chiaki.stopAutoConnect();
        root.showMainView();
    }

    function cancel() {
        if(!allowClose)
            return;
        view.textVisible = false;
        infoLabel.text = qsTr("Cancelling connection...");
        failTimer.start();
    }

    Keys.onEscapePressed: view.cancel()

    Shortcut {
        sequence: "Ctrl+Q"
        onActivated: view.cancel()
    }

    MouseArea {
        anchors.fill: parent
        enabled: view.allowClose
        acceptedButtons: Qt.RightButton
        onClicked: view.cancel()
    }

    Label {
        id: infoLabel
        anchors.left: parent.left
        anchors.top: parent.top
        anchors.leftMargin: parent.width < 800 ? 36 : 48
        anchors.topMargin: parent.height * 0.175
        font.pixelSize: parent.width < 800 ? 30 : 42
        font.weight: Font.Medium
        color: T.text
        opacity: view.allowClose ? 1.0 : 0.0
        visible: opacity
        text: qsTr("Waiting for console...")

        Behavior on opacity { NumberAnimation { duration: 250 } }
    }

    Item {
        anchors {
            top: parent.verticalCenter
            left: parent.left
            right: parent.right
            bottom: parent.bottom
        }

        BusyIndicator {
            id: spinner
            anchors.centerIn: parent
            width: 70
            height: width
            running: false
            visible: false
        }
        // Same glass hint bar as the home screen.
        Rectangle {
            id: closeMessageLabel
            anchors {
                left: parent.left
                bottom: parent.bottom
                leftMargin: view.width < 800 ? 28 : 40
                bottomMargin: view.width < 800 ? 18 : 28
            }
            height: 66; radius: 33
            width: hintRow.width + 42
            color: T.glass
            border.width: 1; border.color: T.line
            opacity: textVisible ? 1.0 : 0.0
            visible: opacity
            Behavior on opacity { NumberAnimation { duration: 250 } }
            Row {
                id: hintRow
                anchors.verticalCenter: parent.verticalCenter
                x: 16
                spacing: 10
                C.Glyph {
                    anchors.verticalCenter: parent.verticalCenter
                    visible: Chiaki.controllers.length > 0
                    name: "moon"
                }
                Label {
                    anchors.verticalCenter: parent.verticalCenter
                    font.pixelSize: 20
                    color: T.text2
                    text: Chiaki.controllers.length ? qsTr("Cancel") : qsTr("Press Escape or right-click to cancel")
                }
            }
        }
    }

    Timer {
        interval: 1500
        running: true
        onTriggered: {
            view.allowClose = true
            view.textVisible = true
        }
    }

    Timer {
        id: failTimer
        interval: 2000
        running: false
        onTriggered: view.stop();
    }

    Connections {
        target: Chiaki

        function onWakeupStartFailed() {
            view.textVisible = false;
            infoLabel.text = qsTr("Timed out waiting for console. Exiting...");
            failTimer.start();
        }
    }
}
