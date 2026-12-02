import QtQuick
import QtQuick.Effects
import "Theme.js" as T

// Icon from the bundled Material Symbols Rounded font (gui/res/fonts). `name` is either a
// Material Symbols name ("settings") or one of the app's older icon names ("quality"), mapped
// below. `filled` shows the solid version, used for the focused item. Names Material doesn't
// have (the console silhouette, the Options badge) fall back to the app's own SVGs.
Item {
    id: icon
    property string name
    property bool filled: false
    property color color: T.text
    property real size: 32
    implicitWidth: size
    implicitHeight: size

    // App icon names -> Material Symbols. Keep in sync with subset-material-symbols.py.
    readonly property var aliases: ({
        "back": "arrow_back", "chevron": "chevron_right", "controller": "sports_esports",
        "disconnect": "videogame_asset_off", "fit": "fit_screen", "globe": "public", "hdr": "hdr_on",
        "mic-off": "mic_off", "picture": "tune", "plus": "add", "power": "power_settings_new",
        "quality": "high_quality", "rest": "bedtime", "signal": "signal_cellular_alt", "stats": "monitoring",
        "volume": "volume_up", "battery": "battery_horiz_075"
    })
    readonly property var codepoints: ({
        "arrow_back": "\ue5c4", "check": "\ue668", "chevron_right": "\ue5cc", "sports_esports": "\uea28",
        "videogame_asset_off": "\ue500", "fit_screen": "\uea10", "public": "\ue80b", "hdr_on": "\ue3ee",
        "mic": "\ue31d", "mic_off": "\ue02b", "tune": "\ue429", "add": "\ue145",
        "power_settings_new": "\uf8c7", "high_quality": "\ue024", "bedtime": "\uf159", "settings": "\ue8b8",
        "signal_cellular_alt": "\ue202", "monitoring": "\uf190", "volume_up": "\ue050", "download": "\uf090",
        "info": "\ue88e", "battery_horiz_075": "\uf8b0", "close": "\ue5cd", "refresh": "\ue5d5",
        "wifi": "\ue63e", "lan": "\ueb2f", "person": "\uf0d3", "inventory_2": "\ue1a1",
        "keyboard": "\ue312", "equalizer": "\ue01d", "play_arrow": "\ue037", "link": "\ue250",
        "check_circle": "\uf0be", "radio_button_unchecked": "\ue836", "error": "\uf8b6", "warning": "\uf083",
        "schedule": "\uefd6", "update": "\ue923"
    })
    readonly property string symbol: aliases[name] || name
    readonly property string glyph: codepoints[symbol] || ""

    Text {
        anchors.centerIn: parent
        visible: icon.glyph !== ""
        text: icon.glyph
        color: icon.color
        font.family: T.iconFont
        font.pixelSize: Math.round(Math.min(icon.width, icon.height) || icon.size)
        font.variableAxes: ({ "FILL": icon.filled ? 1 : 0, "wght": icon.filled ? 500 : 400, "GRAD": 0, "opsz": 48 })
        renderType: Text.QtRendering
    }
    // Fallback SVGs. The console glyphs (design/generated-assets) are monochrome white: they
    // get a filled version for the selected item and take `color` like the font icons.
    readonly property var tintable: ["console", "console-add"]
    readonly property bool tinted: tintable.indexOf(name) >= 0
    Image {
        id: svg
        anchors.fill: parent
        visible: icon.glyph === "" && icon.name !== "" && !icon.tinted
        source: icon.glyph === "" && icon.name !== ""
            ? "qrc:/icons/portal/" + (icon.filled && icon.name === "console" ? "console-filled" : icon.name) + ".svg" : ""
        sourceSize: Qt.size(Math.max(icon.width, icon.size) * 2, Math.max(icon.height, icon.size) * 2)
        fillMode: Image.PreserveAspectFit
    }
    MultiEffect {
        anchors.fill: svg
        visible: icon.tinted && svg.status === Image.Ready
        source: svg
        colorization: 1.0
        colorizationColor: icon.color
    }
}
