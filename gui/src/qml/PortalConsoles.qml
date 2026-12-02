import QtQuick
import QtQuick.Controls
import org.streetpea.chiaking
import QtQuick.Shapes
import "controls" as C
import "controls/Theme.js" as T

// Consoles screen: shared top bar, a row of console cards plus an "Add console" card,
// and controller hints. Pure view: selection and actions live in MainView.
// currentIndex runs over entries and one extra slot (== entries.length) for "Add console".
Item {
    id: consoles
    property var entries: []                // [{ backendIndex, host, key }]
    property int currentIndex: 0
    property bool controllerConnected: false
    property bool streamerMode: false
    property var connectionLabel: host => ""
    property var statusLabel: host => ""
    // The screen drawn behind (the home globe), blurred under the glass cards.
    property Item backdrop: null
    readonly property bool compact: width < 800
    readonly property real margin: compact ? 28 : 40
    readonly property bool addSelected: currentIndex >= entries.length
    readonly property var selectedHost: !addSelected && currentIndex >= 0 ? entries[currentIndex].host : null
    signal selectRequested(int index)
    signal activateRequested(int index)
    signal optionsRequested()
    signal manageRequested()
    signal backRequested()
    signal homeRequested()
    signal quickMenuRequested()
    signal settingsRequested()
    signal connectionRequested()

    function glyph(name) {
        return typeof root !== "undefined" && root.controllerButton ? root.controllerButton(name) : "";
    }
    function displayName(host) {
        // Manual unregistered entries use their address as their name.
        if (streamerMode && host.name === host.address) return qsTr("Saved console");
        return host.name || (host.ps5 ? "PS5" : qsTr("PlayStation"));
    }
    function statusColor(host) {
        if (host.state === "standby") return T.warn;
        if (!host.registered) return "#eef4ff";
        if (host.discovered) return T.good;
        if (host.duid) return "#8ab8ff";
        return "#8f8ba0";
    }

    onCurrentIndexChanged: cards.positionViewAtIndex(currentIndex, ListView.Contain)

    // No background of its own: the home globe (backdrop) shows through, as in the prototype.
    PortalTopBar {
        id: topBar
        anchors { left: parent.left; right: parent.right; top: parent.top }
        currentAction: 1
        controllerConnected: consoles.controllerConnected
        compact: consoles.compact
        margin: consoles.margin
        onHomeRequested: consoles.homeRequested()
        onConsolesRequested: {}
        onQuickMenuRequested: consoles.quickMenuRequested()
        onSettingsRequested: consoles.settingsRequested()
        onConnectionRequested: consoles.connectionRequested()
    }

    Column {
        id: heading
        x: consoles.margin + 8
        y: Math.max(topBar.height + 20, parent.height * 0.17)
        width: Math.min(parent.width - 2 * x, 760)
        spacing: 12
        Label {
            text: qsTr("Consoles")
            font.pixelSize: consoles.compact ? 30 : 42
            font.weight: Font.Medium
            color: T.text
        }
        Label {
            width: parent.width
            text: consoles.entries.length
                ? qsTr("Choose where to play. Consoles in rest mode wake up when you connect.")
                : (Chiaki.discoveryEnabled
                   ? qsTr("Turn on your console or leave it in rest mode on the same network, or sign in to PlayStation Network.")
                   : qsTr("Console discovery is off. Turn it on in Add / manage, or add a console manually."))
            wrapMode: Text.WordWrap
            font.pixelSize: consoles.compact ? 16 : 20
            color: T.text2
        }
    }

    ListView {
        id: cards
        anchors { left: parent.left; right: parent.right }
        readonly property real rowTop: heading.y + heading.height + (consoles.compact ? 16 : 28)
        readonly property real rowBottom: consoles.height - consoles.margin - 84
        // Prototype: cards at y = 300 on the Deck's 800 px; lower only if the heading needs it.
        y: Math.max(rowTop, Math.round(consoles.height * 0.375)) - 12
        height: cardHeight + 24
        // Landscape console cards (standing console on the left), narrower "Add" card.
        readonly property real cardWidth: consoles.compact ? 340 : 440
        readonly property real addWidth: consoles.compact ? 220 : 270
        readonly property real cardHeight: Math.max(200, Math.min(consoles.compact ? 230 : 290, rowBottom - y - 24))
        orientation: ListView.Horizontal
        spacing: 24
        leftMargin: consoles.margin; rightMargin: consoles.margin
        clip: false
        boundsBehavior: Flickable.StopAtBounds
        model: consoles.entries.length + 1
        currentIndex: consoles.currentIndex
        highlightFollowsCurrentItem: false
        Behavior on contentX { NumberAnimation { duration: 200; easing.type: Easing.OutCubic } }

        delegate: Item {
            id: slot
            required property int index
            readonly property bool isAdd: index >= consoles.entries.length
            readonly property var host: isAdd ? null : consoles.entries[index].host
            readonly property bool selected: index === consoles.currentIndex
            width: isAdd ? cards.addWidth : cards.cardWidth
            height: cards.height

            Item {
                id: card
                width: parent.width
                height: cards.cardHeight
                anchors.verticalCenter: parent.verticalCenter

                // Focus look shared by every focusable surface: soft halo outside the ring.
                Rectangle {
                    anchors.fill: parent; anchors.margins: -5
                    radius: T.rCard + 5
                    color: "transparent"
                    border.width: 5; border.color: "#12ffffff"
                    visible: slot.selected
                }
                // Glass on every card, "Add console" included: over the globe a see-through card
                // let the stars run through its text.
                C.GlassBackground {
                    anchors.fill: parent
                    radius: T.rCard
                    source: consoles.backdrop
                    // Where this card sits over the backdrop (re-evaluated as the row scrolls).
                    sourceRect: {
                        cards.contentX; slot.x; card.y; cards.y;
                        const p = consoles.backdrop ? card.mapToItem(consoles.backdrop, 0, 0) : Qt.point(0, 0);
                        return Qt.rect(p.x, p.y, card.width, card.height);
                    }
                }
                Rectangle {
                    anchors.fill: parent
                    radius: T.rCard
                    color: slot.isAdd ? (slot.selected ? T.tileFocus : "#08ffffff")
                         : slot.selected ? T.tileFocus : cardMouse.containsMouse ? "#0dffffff" : "transparent"
                    border.width: slot.selected ? 2 : 0
                    border.color: T.ring
                    Behavior on color { ColorAnimation { duration: T.fast } }
                }
                // "Add console": dashed outline.
                Shape {
                    anchors.fill: parent
                    visible: slot.isAdd && !slot.selected
                    preferredRendererType: Shape.CurveRenderer
                    ShapePath {
                        strokeColor: "#29ffffff"
                        strokeWidth: 2
                        strokeStyle: ShapePath.DashLine
                        dashPattern: [4, 3]
                        fillColor: "transparent"
                        startX: T.rCard; startY: 1
                        PathLine { x: card.width - T.rCard; y: 1 }
                        PathArc { x: card.width - 1; y: T.rCard; radiusX: T.rCard - 1; radiusY: T.rCard - 1 }
                        PathLine { x: card.width - 1; y: card.height - T.rCard }
                        PathArc { x: card.width - T.rCard; y: card.height - 1; radiusX: T.rCard - 1; radiusY: T.rCard - 1 }
                        PathLine { x: T.rCard; y: card.height - 1 }
                        PathArc { x: 1; y: card.height - T.rCard; radiusX: T.rCard - 1; radiusY: T.rCard - 1 }
                        PathLine { x: 1; y: T.rCard }
                        PathArc { x: T.rCard; y: 1; radiusX: T.rCard - 1; radiusY: T.rCard - 1 }
                    }
                }

                // Console card: the standing console on the left, details and action on the right.
                Item {
                    anchors.fill: parent
                    anchors { leftMargin: 18; rightMargin: 26; topMargin: 22; bottomMargin: 24 }
                    visible: !slot.isAdd
                    Image {
                        id: art
                        anchors { left: parent.left; verticalCenter: parent.verticalCenter }
                        height: Math.min(parent.height, 244)
                        // The generated renders are slimmer (≈1:3.05) than the real console seen
                        // at three quarters: widened by 30%.
                        width: Math.round(height * 368 / 976 * 1.3)
                        fillMode: Image.Stretch
                        smooth: true; mipmap: true
                        // design/generated-assets: tall console for PS5, slab for PS4; blue light
                        // when on, amber in rest mode.
                        source: slot.host ? "qrc:/icons/art/console-" + (slot.host.ps5 ? "tall-disc" : "slab")
                            + (slot.host.state === "standby" ? "-rest" : "-on") + ".png" : ""
                    }
                    Item {
                        anchors { left: art.right; right: parent.right; top: parent.top; bottom: parent.bottom; leftMargin: 18 }
                        Column {
                            anchors { left: parent.left; right: parent.right; top: parent.top; topMargin: 10 }
                            spacing: 6
                            Label {
                                width: parent.width
                                bottomPadding: 4
                                text: slot.host ? consoles.displayName(slot.host) : ""
                                textFormat: Text.PlainText
                                wrapMode: Text.WordWrap
                                maximumLineCount: 2
                                elide: Text.ElideRight
                                font.pixelSize: consoles.compact ? 21 : 25
                                font.weight: Font.Medium
                                color: T.text
                            }
                            Row {
                                spacing: 9
                                width: parent.width
                                Rectangle {
                                    anchors.verticalCenter: parent.verticalCenter
                                    width: 10; height: 10; radius: 5
                                    color: slot.host ? consoles.statusColor(slot.host) : "transparent"
                                }
                                Label {
                                    width: parent.width - 19
                                    text: slot.host ? consoles.statusLabel(slot.host) : ""
                                    wrapMode: Text.WordWrap
                                    maximumLineCount: 2
                                    elide: Text.ElideRight
                                    font.pixelSize: consoles.compact ? 15 : 17
                                    color: T.text2
                                }
                            }
                            Label {
                                width: parent.width
                                visible: !!(slot.host && slot.host.app)
                                text: slot.host && slot.host.app ? qsTr("Playing %1").arg(slot.host.app) : ""
                                textFormat: Text.PlainText
                                wrapMode: Text.WordWrap
                                maximumLineCount: 2
                                elide: Text.ElideRight
                                font.pixelSize: 15
                                color: T.text3
                            }
                        }
                        // Action pill on every card: white on the selected one.
                        Rectangle {
                            anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
                            height: consoles.compact ? 50 : 58; radius: height / 2
                            color: slot.selected ? T.pillFocus : "#14ffffff"
                            border.width: slot.selected ? 0 : 1
                            border.color: "#1fffffff"
                            Behavior on color { ColorAnimation { duration: T.fast } }
                            Row {
                                anchors.centerIn: parent
                                spacing: 12
                                C.Glyph {
                                    anchors.verticalCenter: parent.verticalCenter
                                    visible: consoles.controllerConnected
                                    name: "cross"
                                    size: 30
                                    inverted: slot.selected
                                }
                                Text {
                                    anchors.verticalCenter: parent.verticalCenter
                                    text: slot.host ? consoles.connectionLabel(slot.host) : ""
                                    font.pixelSize: consoles.compact ? 17 : 19
                                    font.weight: Font.Medium
                                    color: slot.selected ? T.pillFocusText : T.text
                                }
                            }
                        }
                    }
                }

                // "Add console" card.
                Column {
                    anchors.centerIn: parent
                    width: parent.width - 48
                    spacing: 10
                    visible: slot.isAdd
                    Image {
                        anchors.horizontalCenter: parent.horizontalCenter
                        width: 120; height: 120
                        source: "qrc:/icons/art/add-console.png"
                        smooth: true; mipmap: true
                    }
                    Label {
                        width: parent.width
                        topPadding: 6
                        horizontalAlignment: Text.AlignHCenter
                        text: qsTr("Add console")
                        font.pixelSize: consoles.compact ? 20 : 23
                        font.weight: Font.Medium
                        color: T.text
                    }
                    Label {
                        width: parent.width
                        horizontalAlignment: Text.AlignHCenter
                        text: qsTr("Sign in to PlayStation Network, find consoles nearby, or enter an address.")
                        wrapMode: Text.WordWrap
                        lineHeight: 1.15
                        font.pixelSize: 15
                        color: T.text2
                    }
                }

                MouseArea {
                    id: cardMouse
                    anchors.fill: parent
                    hoverEnabled: true
                    onClicked: {
                        if (slot.selected) consoles.activateRequested(slot.index);
                        else consoles.selectRequested(slot.index);
                    }
                }
                Accessible.role: Accessible.Button
                Accessible.name: slot.isAdd ? qsTr("Add console") : (slot.host ? consoles.displayName(slot.host) : "")
            }
        }
    }

    // No consoles yet: the console, light off, in the empty space right of the "Add" card.
    Image {
        visible: consoles.entries.length === 0 && !consoles.compact
        width: 520; height: 300
        x: parent.width - consoles.margin - width
        y: cards.y + (cards.height - height) / 2
        source: visible ? "qrc:/icons/art/empty-state.png" : ""
        smooth: true; mipmap: true
    }

    // Controller hints (also tap targets), in the same glass bar as the home screen.
    Rectangle {
        anchors.left: parent.left; anchors.leftMargin: consoles.margin
        anchors.bottom: parent.bottom; anchors.bottomMargin: consoles.margin - 10
        height: consoles.compact ? 56 : 66; radius: height / 2
        width: hintsRow.width + 16
        color: T.glass
        border.width: 1; border.color: T.line
        Row {
            id: hintsRow
            anchors.verticalCenter: parent.verticalCenter
            x: 8
            spacing: 6
            component Hint: Rectangle {
                id: hint
                property string glyphName
                property string label
                property bool primary: false
                signal activated()
                height: 48; radius: 24
                width: hintRow.width + 28
                color: hintMouse.pressed ? T.tileFocus : hintMouse.containsMouse ? T.tileHover : "transparent"
                Row {
                    id: hintRow
                    anchors.centerIn: parent
                    spacing: 10
                    C.Glyph {
                        anchors.verticalCenter: parent.verticalCenter
                        name: hint.glyphName
                    }
                    Label {
                        anchors.verticalCenter: parent.verticalCenter
                        text: hint.label
                        color: hint.primary ? T.text : T.text2
                        font.pixelSize: consoles.compact ? 17 : 20
                        font.weight: hint.primary ? Font.Medium : Font.Normal
                    }
                }
                MouseArea { id: hintMouse; anchors.fill: parent; hoverEnabled: true; onClicked: hint.activated() }
            }
            Hint {
                primary: true; glyphName: "cross"
                label: consoles.addSelected ? qsTr("Add console") : (consoles.selectedHost ? consoles.connectionLabel(consoles.selectedHost) : "")
                onActivated: consoles.activateRequested(consoles.currentIndex)
            }
            Hint { glyphName: "box"; label: qsTr("Options"); visible: !consoles.addSelected; onActivated: consoles.optionsRequested() }
            Hint { glyphName: "pyramid"; label: qsTr("Add / manage"); onActivated: consoles.manageRequested() }
            Hint { glyphName: "moon"; label: qsTr("Back"); onActivated: consoles.backRequested() }
        }
    }
}
