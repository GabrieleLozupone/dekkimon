import QtQuick
import "Theme.js" as T

// Fill + focus look shared by rows, tiles and cards (design/ui-prototype: .row / .tile and
// .focused): a faint tile, and when focused a brighter fill, a white ring and a soft halo.
Rectangle {
    id: surface
    property bool focused: false
    property bool hovered: false
    // Hairline edge on unfocused tiles; off for list items with no fill of their own.
    property bool outline: true
    radius: T.rRow
    color: focused ? T.tileFocus : hovered ? T.tileHover : T.tile
    border.width: focused ? 2 : outline ? 1 : 0
    border.color: focused ? T.ring : "#0affffff"
    Behavior on color { ColorAnimation { duration: T.fast } }
    Rectangle {
        anchors.fill: parent; anchors.margins: -5
        radius: surface.radius + 5
        color: "transparent"
        border.width: 5; border.color: "#12ffffff"
        visible: surface.focused
    }
}
