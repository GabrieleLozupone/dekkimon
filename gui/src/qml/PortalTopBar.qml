import QtQuick
import QtQuick.Controls
import org.streetpea.chiaking
import "controls" as C
import "controls/ConnectionText.js" as Conn
import "controls/Theme.js" as T

// Shared top bar of the home and consoles screens: icon tab pill on the left, connection
// chip and clock on the right. currentAction: 0 = Remote Play, 1 = Consoles, 2 = Settings.
Item {
    id: bar
    property int currentAction: 0
    property bool controllerConnected: false
    property bool compact: false
    property real margin: 40
    property string clockText: Qt.formatTime(new Date(), "h:mm AP")
    signal homeRequested()
    signal consolesRequested()
    signal quickMenuRequested()
    signal settingsRequested()
    signal connectionRequested()
    height: tabs.y + tabs.height

    Timer { interval: 15000; running: bar.visible; repeat: true; triggeredOnStart: true
        onTriggered: bar.clockText = Qt.formatTime(new Date(), "h:mm AP") }

    Rectangle {
        id: tabs
        x: bar.margin; y: bar.margin - 8
        height: 76; width: tabRow.width + 14
        radius: height / 2
        color: T.glass
        border.width: 1; border.color: T.line
        Row {
            id: tabRow
            anchors.centerIn: parent
            spacing: 4
            Repeater {
                model: [
                    { icon: "controller", label: qsTr("Remote Play") },
                    { icon: "console", label: qsTr("Consoles") },
                    { icon: "settings", label: qsTr("Settings") }
                ]
                delegate: Rectangle {
                    id: tab
                    required property var modelData
                    required property int index
                    readonly property bool current: bar.currentAction === index
                    width: 62; height: 62; radius: 31
                    // The current tab: grey disc, filled icon (it follows L1 / R1).
                    color: current ? "#1fffffff" : tabMouse.containsMouse ? "#14ffffff" : "transparent"
                    Behavior on color { ColorAnimation { duration: T.fast } }
                    C.Icon {
                        anchors.centerIn: parent
                        width: 32; height: 32
                        filled: tab.current
                        name: tab.modelData.icon
                        color: tab.current ? T.text : T.text2
                    }
                    Accessible.role: Accessible.PageTab
                    Accessible.name: modelData.label
                    MouseArea {
                        id: tabMouse
                        anchors.fill: parent
                        hoverEnabled: true
                        onClicked: [bar.homeRequested, bar.consolesRequested, bar.settingsRequested][tab.index]()
                    }
                }
            }
        }
    }
    // Status corner: connection chip (tap for details) and clock.
    Row {
        anchors.right: parent.right; anchors.rightMargin: bar.margin
        anchors.verticalCenter: tabs.verticalCenter
        spacing: 18
        Rectangle {
            anchors.verticalCenter: parent.verticalCenter
            visible: Conn.shown(Chiaki.wifi)
            height: 52; radius: 26
            width: linkRow.width + 40
            color: linkMouse.pressed ? T.tileFocus : linkMouse.containsMouse ? T.tileHover : T.glass
            border.width: 1; border.color: T.line
            Row {
                id: linkRow
                anchors.centerIn: parent
                spacing: 10
                C.SignalBars {
                    anchors.verticalCenter: parent.verticalCenter
                    width: 24; height: 20
                    level: Conn.bars(Chiaki.wifi)
                    wired: !!Chiaki.wifi && Chiaki.wifi.kind === "wired"
                }
                Label {
                    anchors.verticalCenter: parent.verticalCenter
                    text: Conn.qualityLabel(Chiaki.wifi)
                    color: T.text
                    font.pixelSize: bar.compact ? 16 : 19
                    font.weight: Font.Medium
                }
            }
            Accessible.role: Accessible.Button
            Accessible.name: qsTr("Connection: %1").arg(Conn.qualityLabel(Chiaki.wifi))
            MouseArea { id: linkMouse; anchors.fill: parent; hoverEnabled: true; onClicked: bar.connectionRequested() }
        }
        Label {
            anchors.verticalCenter: parent.verticalCenter
            text: bar.clockText
            color: T.text
            font.pixelSize: bar.compact ? 20 : 25
            font.weight: Font.Medium
        }
    }
}
