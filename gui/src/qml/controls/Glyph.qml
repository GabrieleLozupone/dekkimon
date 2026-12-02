import QtQuick
import org.streetpea.chiaking
import "Theme.js" as T

// Controller button glyph, as in design/ui-prototype (.glyph): a white disc with a dark letter,
// shoulder and menu buttons as a rounded key. `inverted` is the version drawn on a focused
// (white) pill: dark disc, white letter.
// Names: the app's face-button names (cross = A, moon/circle = B, box = X, pyramid = Y), "l1",
// "r1", "l3", "r3", "r4", "options". With a PlayStation controller the face buttons use the
// PlayStation symbols from buttons-ps.svg instead of letters.
Rectangle {
    id: glyph
    property string name
    property bool inverted: false
    property real size: 32
    readonly property bool playStation: {
        const list = Chiaki.controllers || [];
        for (let i = 0; i < list.length; ++i)
            if (list[i].playStation) return true;
        return false;
    }
    readonly property var letters: ({ "cross": "A", "moon": "B", "circle": "B", "box": "X", "pyramid": "Y",
                                      "l1": "L1", "r1": "R1", "l2": "L2", "r2": "R2", "l3": "L3", "r3": "R3",
                                      "l4": "L4", "r4": "R4", "l5": "L5", "r5": "R5" })
    readonly property bool face: ["cross", "moon", "circle", "box", "pyramid"].indexOf(name) >= 0
    readonly property bool shoulder: !face && name !== "options"
    readonly property bool psSymbol: face && playStation

    implicitWidth: shoulder ? Math.round(size * 1.31) : size
    implicitHeight: size
    radius: shoulder ? Math.round(size / 4) : height / 2
    color: inverted ? T.pillFocusText : "#f1f2f5"

    Text {
        anchors.centerIn: parent
        visible: !glyph.psSymbol && glyph.name !== "options"
        text: glyph.letters[glyph.name] || ""
        color: glyph.inverted ? "#ffffff" : T.pillFocusText
        font.pixelSize: Math.round(glyph.size * (glyph.shoulder ? 0.44 : 0.5))
        font.weight: Font.DemiBold
    }
    // Menu / Options button: three lines.
    Column {
        anchors.centerIn: parent
        visible: glyph.name === "options"
        spacing: Math.max(2, Math.round(glyph.size / 12))
        Repeater {
            model: 3
            Rectangle {
                width: Math.round(glyph.size * 0.4); height: Math.max(2, Math.round(glyph.size / 16)); radius: height / 2
                color: glyph.inverted ? "#ffffff" : T.pillFocusText
            }
        }
    }
    // PlayStation symbols: the bundled glyph images are white discs with the symbol cut out.
    Image {
        anchors.centerIn: parent
        visible: glyph.psSymbol
        width: glyph.size; height: width
        sourceSize: Qt.size(glyph.size * 2, glyph.size * 2)
        source: visible ? "image://svg/button-ps#" + glyph.name : ""
    }
}
