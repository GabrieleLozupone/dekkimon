import QtQuick
import QtQuick.Effects
import org.streetpea.chiaking
import "Theme.js" as T

// Modal backdrop (Overlay.modal of the pop-ups): the screen behind, slightly blurred, under a
// dark scrim. `source` is the app's root item. During a stream the video is not part of the
// QML scene, so there it is just the scrim.
Item {
    id: backdrop
    property Item source: null
    property bool blurEnabled: source !== null && source.visible && !Chiaki.session
    // While a pop-up is open over the stream, Main.qml asks the window to blur the whole video.
    property bool counted: false
    function track(open) {
        if (typeof root === "undefined" || root.modalBlurCount === undefined || open === counted)
            return;
        counted = open;
        root.modalBlurCount += open ? 1 : -1;
    }
    onVisibleChanged: track(visible)
    Component.onCompleted: track(visible)
    Component.onDestruction: track(false)

    ShaderEffectSource {
        id: snapshot
        sourceItem: backdrop.blurEnabled ? backdrop.source : null
        live: true
        visible: false
    }
    MultiEffect {
        anchors.fill: parent
        visible: backdrop.blurEnabled
        source: snapshot
        blurEnabled: true
        // Without this the effect pads its output and the blurred copy is drawn off its place.
        autoPaddingEnabled: false
        blur: 0.6
        blurMax: 32
    }
    Rectangle {
        anchors.fill: parent
        color: T.scrim
    }
}
