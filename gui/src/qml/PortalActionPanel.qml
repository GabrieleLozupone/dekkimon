import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Controls.Material
import "controls" as C
import "controls/Theme.js" as T

// Side panel with a title and a list of actions, in the quick-menu style. Used for
// "Console options" and "Add / manage" on the consoles screen (instead of popup menus,
// which do not render reliably in chiaki's offscreen window).
//
// actions: [{ text, detail, icon, run: function, keepOpen, toggle, isOn: function,
//             isEnabled: function, danger }]. Functions are called inside bindings, so the
// rows follow live state (e.g. discovery on/off) without rebuilding the list.
FocusScope {
    id: panel
    property color panelColor: "#e6121520"
    Material.theme: Material.Dark
    property bool spatialNavScope: true
    property string title
    property string subtitle
    property string info          // optional details block under the actions
    property var actions: []
    signal closeRequested()

    function focusFirst() {
        for (let i = 0; i < rows.count; ++i) {
            const row = rows.itemAt(i);
            if (row && row.enabled) { row.forceActiveFocus(Qt.TabFocusReason); return; }
        }
        panel.forceActiveFocus(Qt.TabFocusReason);
    }

    Keys.onEscapePressed: closeRequested()
    Keys.onBackPressed: closeRequested()
    Keys.onNoPressed: closeRequested()
    Keys.onYesPressed: closeRequested()

    Rectangle {
        anchors.fill: parent
        color: panel.panelColor
        Rectangle { width: 1; height: parent.height; color: T.line }
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.leftMargin: 24; anchors.rightMargin: 24; anchors.topMargin: 28
        spacing: 12

        RowLayout {
            spacing: 14
            Layout.bottomMargin: 6
            RoundButton {
                Layout.preferredWidth: 50; Layout.preferredHeight: 50
                focusPolicy: Qt.NoFocus
                contentItem: C.Icon { name: "back"; size: 26 }
                background: Rectangle { radius: 25; color: parent.hovered ? T.tileHover : T.tile }
                onClicked: panel.closeRequested()
                Accessible.name: qsTr("Back")
            }
            ColumnLayout {
                Layout.fillWidth: true
                spacing: 2
                Label { Layout.fillWidth: true; text: panel.title; font.pixelSize: 25; font.weight: Font.Medium; color: T.text; elide: Text.ElideRight }
                Label { Layout.fillWidth: true; visible: text; text: panel.subtitle; font.pixelSize: 16; color: T.text2; elide: Text.ElideRight }
            }
        }

        Repeater {
            id: rows
            model: panel.actions
            C.Button {
                id: row
                required property var modelData
                required property int index
                readonly property bool on: modelData.isOn ? modelData.isOn() : false
                enabled: modelData.isEnabled ? modelData.isEnabled() : true
                visible: modelData.isVisible ? modelData.isVisible() : true
                firstInFocusChain: index === 0
                lastInFocusChain: index === rows.count - 1
                Layout.fillWidth: true
                Layout.preferredHeight: Math.max(T.quickRowHeight, rowText.implicitHeight + 28)
                leftPadding: 22; rightPadding: 20
                text: modelData.text
                background: C.FocusSurface { focused: row.activeFocus; hovered: row.hovered; opacity: row.enabled ? 1 : 0.45 }
                contentItem: RowLayout {
                    spacing: 16
                    opacity: row.enabled ? 1 : 0.6
                    C.Icon {
                        Layout.preferredWidth: 30; Layout.preferredHeight: 30
                        name: (row.modelData.icon || "chevron")
                        filled: row.activeFocus
                        color: row.modelData.danger ? T.bad : T.text
                    }
                    Column {
                        id: rowText
                        Layout.fillWidth: true
                        spacing: 3
                        Text {
                            width: parent.width
                            text: row.modelData.text
                            color: row.modelData.danger ? T.bad : T.text
                            font.pixelSize: 21; font.weight: Font.Medium; elide: Text.ElideRight
                        }
                        Text {
                            width: parent.width
                            visible: text
                            text: row.modelData.detail || ""
                            color: T.text2; font.pixelSize: 16; wrapMode: Text.WordWrap
                        }
                    }
                    Rectangle {
                        visible: !!row.modelData.toggle
                        Layout.preferredWidth: 60; Layout.preferredHeight: 34
                        radius: 17
                        color: row.on ? T.switchOn : T.switchOff
                        Behavior on color { ColorAnimation { duration: 180 } }
                        Rectangle {
                            width: 28; height: 28; radius: 14
                            y: 3; x: row.on ? parent.width - width - 3 : 3
                            color: row.on ? T.knobOn : T.knobOff
                            Behavior on x { NumberAnimation { duration: 140; easing.type: Easing.OutCubic } }
                        }
                    }
                }
                onClicked: {
                    const action = row.modelData;
                    if (!action.keepOpen && !action.toggle)
                        panel.closeRequested();
                    if (action.run)
                        action.run();
                }
            }
        }

        Rectangle {
            visible: !!panel.info
            Layout.fillWidth: true
            Layout.topMargin: 4
            Layout.preferredHeight: infoText.implicitHeight + 36
            radius: T.rRow
            color: T.tile
            Label {
                id: infoText
                anchors { left: parent.left; right: parent.right; verticalCenter: parent.verticalCenter }
                anchors.leftMargin: 22; anchors.rightMargin: 22
                text: panel.info
                textFormat: Text.PlainText
                wrapMode: Text.WrapAnywhere
                font.pixelSize: 17
                color: T.text2
                lineHeight: 1.3
            }
        }
        Item { Layout.fillHeight: true }
    }
}
