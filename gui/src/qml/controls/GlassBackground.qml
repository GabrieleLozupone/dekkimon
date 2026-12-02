import QtQuick
import QtQuick.Effects
import org.streetpea.chiaking
import "Theme.js" as T

// Frosted-glass background for a panel: a blurred copy of `source` (the screen behind the
// panel, in the same coordinates as `sourceRect`) under a dark tint and a hairline edge.
// With no source, or when blur is off, it is the solid tint (as over the video, which is
// drawn by libplacebo below the QML layer and can't be sampled here).
Item {
    id: glass
    property Item source: null
    property rect sourceRect: Qt.rect(0, 0, width, height)
    property bool blurEnabled: source !== null && source.visible
    property real radius: 0
    property bool leftEdge: false
    // Tint over the blur, and the colour used when nothing can be blurred.
    property color tint: T.glass
    property color solidTint: T.glassSolid
    // Colour under the blur where the screen behind is transparent (the app background).
    property color base: "#070b18"
    readonly property bool blurred: blurEnabled && effect.visible
    // Over the stream the window itself blurs the video under QML pop-ups (Main.videoBlurRect).
    readonly property bool overBlurredVideo: !blurEnabled && !!Chiaki.session && !!Chiaki.window && !!Chiaki.window.videoBlurActive

    // Opaque base: the snapshot is transparent where the screen has no background of its own,
    // and the real (sharp) screen must not show through there.
    Rectangle {
        anchors.fill: parent
        radius: glass.radius
        visible: glass.blurEnabled
        color: glass.base
    }
    ShaderEffectSource {
        id: snapshot
        sourceItem: glass.blurEnabled ? glass.source : null
        sourceRect: glass.sourceRect
        live: true
        hideSource: false
        visible: false
    }
    MultiEffect {
        id: effect
        anchors.fill: parent
        visible: glass.blurEnabled
        source: snapshot
        blurEnabled: true
        // Without this the effect pads its output and the blurred copy is drawn off its place.
        autoPaddingEnabled: false
        blur: 1.0
        blurMax: 64
        blurMultiplier: 0.6
        saturation: 0.5
        brightness: 0.04
        maskEnabled: glass.radius > 0
        maskSource: mask
    }
    Rectangle {
        id: mask
        anchors.fill: parent
        radius: glass.radius
        visible: false
        layer.enabled: glass.radius > 0
    }
    Rectangle {
        anchors.fill: parent
        radius: glass.radius
        color: glass.blurred || glass.overBlurredVideo ? glass.tint : glass.solidTint
        border.width: glass.radius > 0 ? 1 : 0
        border.color: T.line
    }
    Rectangle {
        visible: glass.leftEdge
        width: 1; height: parent.height
        color: T.line
    }
}
