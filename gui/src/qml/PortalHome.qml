import QtQuick
import QtQuick.Controls
import org.streetpea.chiaking
import "controls" as C
import "controls/Theme.js" as T

// Home screen: icon tab bar, status corner, big call to action, particle globe and
// controller hints. Navigation lives in MainView; this item only renders state
// (currentAction: 0 = Remote Play / connect, 1 = consoles tab, 2 = quick menu).
Item {
    id: homeView
    property string consoleName: ""
    property string connectText: qsTr("Connect")
    property string statusText: ""
    property int currentAction: 0
    // 0..1 while the quick menu slides in; the globe moves left to stay in view.
    property real sidebar: 0
    property bool controllerConnected: false
    // false: only the globe is drawn (the consoles screen is on top of it).
    property bool showContent: true
    property alias globe: globe
    readonly property bool compact: width < 800
    readonly property real margin: compact ? 28 : 40
    signal homeRequested()
    signal connectRequested()
    signal consolesRequested()
    signal quickMenuRequested()
    signal settingsRequested()
    signal connectionRequested()

    function glyph(name) {
        if (name === "options")
            return "qrc:/icons/portal/options-badge.svg";
        if (["l1", "r1", "l3", "r3"].indexOf(name) >= 0)
            return "qrc:/icons/" + name + ".svg";
        return typeof root !== "undefined" && root.controllerButton ? root.controllerButton(name) : "";
    }

    PortalGlobe {
        id: globe
        objectName: "homeGlobe"
        anchors.fill: parent
        running: homeView.visible
        centerX: width * 0.5
        centerY: height * 0.53
        radius: Math.min(width, height) * 0.36
        MouseArea {
            // The globe itself is the play button for touch and mouse.
            x: globe.centerX - globe.radius; y: globe.centerY - globe.radius
            width: globe.radius * 2; height: width
            enabled: homeView.showContent
            cursorShape: Qt.PointingHandCursor
            onClicked: homeView.connectRequested()
        }
    }

    PortalTopBar {
        visible: homeView.showContent
        anchors { left: parent.left; right: parent.right; top: parent.top }
        currentAction: homeView.currentAction
        controllerConnected: homeView.controllerConnected
        compact: homeView.compact
        margin: homeView.margin
        onHomeRequested: homeView.homeRequested()
        onConsolesRequested: homeView.consolesRequested()
        onQuickMenuRequested: homeView.quickMenuRequested()
        onSettingsRequested: homeView.settingsRequested()
        onConnectionRequested: homeView.connectionRequested()
    }

    // Title: which console Ⓐ connects to, and its state.
    Column {
        visible: homeView.showContent
        anchors.left: parent.left; anchors.leftMargin: homeView.margin + 8
        anchors.top: parent.top; anchors.topMargin: parent.height * 0.17
        width: Math.max(200, homeView.width * 0.5 - x)
        spacing: 4
        Label {
            width: parent.width
            visible: !!homeView.consoleName
            text: qsTr("Connect to")
            font.pixelSize: homeView.compact ? 16 : 20
            color: T.text2
        }
        Label {
            width: parent.width
            text: homeView.consoleName ? homeView.consoleName : qsTr("Your PlayStation, wherever you play.")
            textFormat: Text.PlainText
            wrapMode: Text.WordWrap
            maximumLineCount: 2
            elide: Text.ElideRight
            font.pixelSize: homeView.compact ? 30 : 42
            font.weight: Font.Medium
            color: T.text
        }
        Label {
            width: parent.width
            topPadding: 6
            visible: text
            text: homeView.statusText
            textFormat: Text.PlainText
            wrapMode: Text.WordWrap
            font.pixelSize: homeView.compact ? 16 : 20
            color: T.text2
        }
    }

    // Main action (press Ⓐ), bottom right: the same glass bar as the hints on the left, with
    // a pill of the hints' height inside. White while it is what Ⓐ does (Remote Play tab).
    Rectangle {
        visible: homeView.showContent
        anchors.right: parent.right; anchors.rightMargin: homeView.margin
        anchors.bottom: parent.bottom; anchors.bottomMargin: homeView.margin - 10
        height: homeView.compact ? 56 : 66; radius: height / 2
        width: cta.width + 18
        color: T.glass
        border.width: 1; border.color: T.line
        Rectangle {
            id: cta
            objectName: "homeConnectButton"
            anchors.centerIn: parent
            width: ctaRow.width + 32
            height: 48
            radius: height / 2
            readonly property bool focused: homeView.currentAction === 0
            color: ctaMouse.pressed ? "#e6e8ee" : focused ? T.pillFocus : ctaMouse.containsMouse ? T.tileHover : "transparent"
            Behavior on color { ColorAnimation { duration: T.fast } }
            Row {
                id: ctaRow
                anchors.verticalCenter: parent.verticalCenter
                x: 8
                spacing: 10
                C.Glyph {
                    anchors.verticalCenter: parent.verticalCenter
                    name: "cross"
                    inverted: cta.focused
                }
                Label {
                    anchors.verticalCenter: parent.verticalCenter
                    text: homeView.connectText
                    color: cta.focused ? T.pillFocusText : T.text
                    font.pixelSize: homeView.compact ? 17 : 20
                    font.weight: Font.Medium
                }
            }
            MouseArea { id: ctaMouse; anchors.fill: parent; hoverEnabled: true; cursorShape: Qt.PointingHandCursor; onClicked: homeView.connectRequested() }
            Accessible.role: Accessible.Button
            Accessible.name: homeView.connectText
        }
    }

    // Controller hints (also tap targets).
    Rectangle {
        visible: homeView.showContent
        anchors.left: parent.left; anchors.leftMargin: homeView.margin
        anchors.bottom: parent.bottom; anchors.bottomMargin: homeView.margin - 10
        height: homeView.compact ? 56 : 66; radius: height / 2
        width: hintsRow.width + 16
        color: T.glass
        border.width: 1; border.color: T.line
    }
    Row {
        id: hintsRow
        visible: homeView.showContent
        anchors.left: parent.left; anchors.leftMargin: homeView.margin + 8
        anchors.bottom: parent.bottom; anchors.bottomMargin: homeView.margin - 10 + ((homeView.compact ? 56 : 66) - 48) / 2
        spacing: 6
        component Hint: Rectangle {
            id: hint
            property var glyphs: []
            property string label
            property bool primary: false
            signal activated()
            height: 48; radius: 24
            width: hintRow.width + 28
            color: primary ? (hintMouse.pressed ? "#323b4a" : "#13ffffff") : hintMouse.containsMouse ? "#1e232c" : "transparent"
            border.width: primary && homeView.currentAction === 0 && homeView.controllerConnected ? 2 : 0
            border.color: "#f2f0ff"
            Row {
                id: hintRow
                anchors.centerIn: parent
                spacing: 8
                Repeater {
                    model: hint.glyphs
                    C.Glyph {
                        required property var modelData
                        anchors.verticalCenter: parent.verticalCenter
                        name: modelData
                    }
                }
                Label {
                    anchors.verticalCenter: parent.verticalCenter
                    text: hint.label
                    color: T.text2
                    font.pixelSize: homeView.compact ? 17 : 20
                }
            }
            MouseArea { id: hintMouse; anchors.fill: parent; hoverEnabled: true; onClicked: hint.activated() }
        }
        Hint { glyphs: ["l1", "r1"]; label: qsTr("Switch tabs"); onActivated: homeView.consolesRequested() }
        Hint { glyphs: ["options"]; label: qsTr("Quick menu"); onActivated: homeView.quickMenuRequested() }
    }
}
