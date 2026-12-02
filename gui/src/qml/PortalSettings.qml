import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Controls.Material
import "controls" as C
import "controls/Theme.js" as T
import "controls/SpatialNav.js" as Nav

// Portal-style settings browser: a stack of pages, each a list of rows built from plain
// descriptors (see PortalSettingsModel.qml). Rows only call the getter/setter they are
// given, so the stored settings and their effect are exactly those of the old dialogs.
//
// rail: true (the main Settings) shows the root pages as a category column on the left and
// the selected category on the right, as in design/ui-prototype. Moving through the column
// shows that category; → or Ⓐ goes into it, ← or Ⓑ comes back to the column.
//
// Descriptor fields (all optional except type/label):
//   type     "header" | "choice" | "toggle" | "slider" | "page" | "action" | "note"
//   label, detail, icon
//   visible  () => bool
//   get/set  choice: option index, toggle: bool, slider: number
//   options  choice: [{ label, detail }]
//   from, to, step, decimals, unit, def    slider (def = default, ✕ resets to it)
//   items    page: descriptor array, or () => array;  note: footnote for the page
//   value    page/action: () => string shown on the right
//   run      action: (settingsView) => void
//   text     type "text": get/set a string, placeholder, inputHint (Qt.ImhDigitsOnly...),
//            secret () => bool (mask the input, e.g. streamer mode), maxLength
//   enabled  () => bool: row shown greyed out and skipped by focus while false
//   fmt      slider: (value) => string shown instead of the number
//   reset    slider: () => void called by ✕ instead of setting def
//   card     note: draw as an info card; icon optional
FocusScope {
    id: ps
    Material.theme: Material.Dark
    Material.accent: "#ffffff"
    Material.foreground: T.text
    property bool spatialNavScope: true
    property string title
    property var items: []
    property string note
    property bool rail: false
    // rail: index into railItems of the category shown on the right.
    property int railIndex: 0
    // rail: true while the focus is in the category (right side), false in the column.
    property bool inContent: false
    readonly property var railItems: rail ? resolve(items).filter(d => d.type === "page" && shown(d)) : []
    readonly property int depth: stack.depth
    signal closeRequested()

    function glyph(name) {
        return typeof root !== "undefined" && root.controllerButton ? root.controllerButton(name) : "";
    }
    function resolve(list) { return typeof list === "function" ? list() : (list || []); }
    function shown(d) { return !d.visible || !!d.visible(); }
    function back() {
        if (rail && !inContent) ps.closeRequested();
        else if (stack.depth > 1) stack.pop();
        else if (rail) focusRail();
        else ps.closeRequested();
    }
    function openPage(d) {
        // In rail mode a root page is a category: select it and go into it.
        const i = rail ? railItems.indexOf(d) : -1;
        if (i < 0) {
            const byLabel = rail ? railItems.findIndex(r => r.label === d.label) : -1;
            if (byLabel >= 0 && stack.depth <= 1) { openCategory(byLabel); return; }
            stack.push(listPage, { title: d.label, source: d.items, note: d.note || "" });
            return;
        }
        openCategory(i);
    }
    function openChoice(d) {
        stack.push(choicePage, { descriptor: d });
    }
    function showCategory(i) {
        if (!rail || i < 0 || i >= railItems.length) return;
        const changed = i !== railIndex || stack.depth !== 1;
        railIndex = i;
        if (!changed && stack.currentItem) return;
        const d = railItems[i];
        stack.replace(null, listPage, { title: d.label, source: d.items, note: d.note || "", isRoot: true });
    }
    function openCategory(i) {
        showCategory(i);
        inContent = true;
        Qt.callLater(focusCurrent);
    }
    function focusRail() {
        inContent = false;
        if (stack.depth > 1) stack.pop(stack.get(0), StackView.Immediate);
        const item = railRepeater.itemAt(railIndex);
        if (item) item.forceActiveFocus(Qt.TabFocusReason);
    }
    function focusCurrent() {
        if (rail && !inContent) { focusRail(); return; }
        if (stack.currentItem) stack.currentItem.restoreFocus();
    }
    onActiveFocusChanged: if (activeFocus && !railColumn.activeFocus && stack.currentItem && !stack.currentItem.activeFocus) focusCurrent()
    Component.onCompleted: {
        if (rail) {
            const d = railItems[railIndex];
            if (d) stack.push(listPage, { title: d.label, source: d.items, note: d.note || "", isRoot: true }, StackView.Immediate);
        } else {
            stack.push(listPage, { title: ps.title, source: Qt.binding(() => ps.items), note: ps.note, isRoot: true }, StackView.Immediate);
        }
    }

    Keys.onEscapePressed: event => { ps.back(); event.accepted = true; }
    Keys.onBackPressed: event => { ps.back(); event.accepted = true; }
    // ← past the left edge of a category's rows goes back to the column (never to another
    // category, as SpatialNav would pick the nearest one).
    Keys.onLeftPressed: event => {
        if (rail && inContent && stack.depth === 1) { focusRail(); event.accepted = true; }
        else event.accepted = false;
    }

    // ---- category column (rail mode) ------------------------------------------------------
    FocusScope {
        id: railColumn
        visible: ps.rail
        width: ps.rail ? 370 : 0
        height: parent.height
        property bool spatialNavScope: true
        Rectangle { anchors.fill: parent; color: "#470a0c11" }
        Rectangle { anchors.right: parent.right; width: 1; height: parent.height; color: T.line }
        Label {
            x: 40; y: 40
            text: ps.title
            font.pixelSize: 34
            font.weight: Font.Medium
            color: T.text
        }
        Column {
            x: 30; y: 34 + 6 + 41 + 20
            width: parent.width - 30 - 20
            spacing: 6
            Repeater {
                id: railRepeater
                model: ps.railItems
                delegate: AbstractButton {
                    id: railItem
                    required property var modelData
                    required property int index
                    readonly property bool current: index === ps.railIndex
                    width: parent.width
                    height: 66
                    text: modelData.label
                    focusPolicy: Qt.StrongFocus
                    onActiveFocusChanged: if (activeFocus) { ps.inContent = false; if (!current) ps.showCategory(index); }
                    onClicked: ps.openCategory(index)
                    Keys.onUpPressed: event => { const p = railRepeater.itemAt(index - 1); if (p) p.forceActiveFocus(Qt.TabFocusReason); event.accepted = true; }
                    Keys.onDownPressed: event => { const n = railRepeater.itemAt(index + 1); if (n) n.forceActiveFocus(Qt.TabFocusReason); event.accepted = true; }
                    Keys.onRightPressed: event => { ps.openCategory(index); event.accepted = true; }
                    Keys.onReturnPressed: event => { ps.openCategory(index); event.accepted = true; }
                    Keys.onEnterPressed: event => { ps.openCategory(index); event.accepted = true; }
                    Accessible.name: modelData.label
                    background: C.FocusSurface {
                        radius: T.rTile
                        outline: false
                        focused: railItem.activeFocus
                        color: railItem.activeFocus ? T.tileFocus : railItem.current ? "#14ffffff"
                             : railItem.hovered ? "#0dffffff" : "transparent"
                    }
                    contentItem: Row {
                        leftPadding: 18
                        spacing: 16
                        C.Icon {
                            anchors.verticalCenter: parent.verticalCenter
                            width: 28; height: 28
                            name: railItem.modelData.icon || ""
                            filled: railItem.activeFocus || railItem.current
                            color: railItem.activeFocus || railItem.current ? T.text : T.text2
                        }
                        Text {
                            anchors.verticalCenter: parent.verticalCenter
                            text: railItem.modelData.label
                            font.pixelSize: 21
                            color: railItem.activeFocus || railItem.current ? T.text : T.text2
                        }
                    }
                }
            }
        }
    }

    StackView {
        id: stack
        x: railColumn.width
        width: parent.width - x
        height: parent.height
        clip: true
        property bool spatialNavScope: true
        pushEnter: Transition { NumberAnimation { property: "x"; from: 18; to: 0; duration: T.normal; easing.type: Easing.OutCubic }
                                NumberAnimation { property: "opacity"; from: 0; to: 1; duration: T.normal } }
        pushExit: Transition { NumberAnimation { property: "opacity"; from: 1; to: 0; duration: 120 } }
        popEnter: Transition { NumberAnimation { property: "opacity"; from: 0; to: 1; duration: 160 } }
        popExit: Transition { NumberAnimation { property: "x"; from: 0; to: 18; duration: 180; easing.type: Easing.InCubic }
                              NumberAnimation { property: "opacity"; from: 1; to: 0; duration: 160 } }
        replaceEnter: Transition { NumberAnimation { property: "x"; from: 18; to: 0; duration: T.normal; easing.type: Easing.OutCubic }
                                   NumberAnimation { property: "opacity"; from: 0; to: 1; duration: T.normal } }
        replaceExit: Transition { NumberAnimation { property: "opacity"; from: 1; to: 0; duration: 100 } }
        // Moving through the category column replaces the page without taking the focus.
        onCurrentItemChanged: Qt.callLater(() => { if (!ps.rail || ps.inContent) ps.focusCurrent(); })
    }

    // ---- shared pieces -------------------------------------------------------------------
    component PageHeader: RowLayout {
        id: hdr
        property string text
        property bool showBack: true
        spacing: 14
        Layout.preferredHeight: 56
        RoundButton {
            visible: hdr.showBack
            Layout.preferredWidth: 50; Layout.preferredHeight: 50
            focusPolicy: Qt.NoFocus
            contentItem: C.Icon { name: "back"; size: 26 }
            background: Rectangle { radius: 25; color: parent.hovered ? T.tileHover : T.tile }
            onClicked: ps.back()
            Accessible.name: qsTr("Back")
        }
        Label {
            Layout.fillWidth: true
            text: hdr.text
            font.pixelSize: 30
            font.weight: Font.Medium
            color: T.text
            elide: Text.ElideRight
        }
    }
    component Hint: Row {
        property string glyphName
        property string label
        spacing: 10
        C.Glyph {
            anchors.verticalCenter: parent.verticalCenter
            visible: !!parent.glyphName
            name: parent.glyphName
        }
        Label { anchors.verticalCenter: parent.verticalCenter; text: parent.label; color: T.text2; font.pixelSize: 19 }
    }
    component HintBar: Row {
        id: hints
        property bool sliderFocused: false
        property bool canReset: false
        spacing: 26
        Hint { visible: hints.sliderFocused; label: qsTr("◀ ▶  Adjust") }
        Hint { visible: hints.sliderFocused; label: qsTr("L1 / R1  Fine") }
        Hint { visible: hints.sliderFocused && hints.canReset; glyphName: "cross"; label: qsTr("Default") }
        Hint { visible: !hints.sliderFocused; glyphName: "cross"; label: qsTr("Select") }
        Hint { glyphName: "moon"; label: qsTr("Back") }
    }
    // Shared scrolling body: keeps the focused row on screen.
    component ScrollBody: Flickable {
        id: flick
        default property alias content: column.data
        property alias column: column
        contentHeight: column.implicitHeight + 32
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        ScrollBar.vertical: ScrollBar { policy: ScrollBar.AsNeeded }
        Behavior on contentY { NumberAnimation { duration: 160; easing.type: Easing.OutCubic } }
        ColumnLayout {
            id: column
            // Room for the focus halo on both sides.
            width: ps.rail ? flick.width - 12 : Math.min(flick.width - 24, 860)
            x: ps.rail ? 6 : Math.max(0, (flick.width - width) / 2)
            y: 6
            spacing: 10
        }
        function ensureVisible(item) {
            let a = item;
            while (a && a !== column) a = a.parent;
            if (!a) return;
            const top = item.mapToItem(column, 0, 0).y;
            const bottom = top + item.height;
            if (top - 16 < contentY) contentY = Math.max(0, top - 70);
            else if (bottom + 16 > contentY + height)
                contentY = Math.min(Math.max(0, contentHeight - height), bottom - height + 70);
        }
        Connections {
            target: flick.Window.window
            function onActiveFocusItemChanged() {
                const w = flick.Window.window;
                if (w && w.activeFocusItem && flick.visible) flick.ensureVisible(w.activeFocusItem);
            }
        }
    }
    // Page frame: header, scrolling rows, hints. Rail mode uses the prototype's content pane
    // margins (34 / 54 / 44), the stand-alone pages the centred 860 px column.
    component PageFrame: Item {
        id: frame
        default property alias content: body.content
        property alias body: body
        property string title
        property bool showBack: true
        property bool sliderFocused: false
        PageHeader {
            id: header
            x: ps.rail ? 44 : Math.max(24, (frame.width - 860) / 2)
            y: ps.rail ? 34 : 18
            width: ps.rail ? frame.width - 44 - 54 : Math.min(frame.width - 48, 860)
            text: frame.title
            showBack: frame.showBack
        }
        ScrollBody {
            id: body
            x: ps.rail ? 44 - 6 : 24
            y: ps.rail ? 110 - 6 : header.y + 56 + 12
            width: ps.rail ? frame.width - 44 - 54 + 12 : frame.width - 48
            height: frame.height - y - (ps.rail ? 78 : 62)
        }
        HintBar {
            x: ps.rail ? frame.width - 54 - width : (frame.width - width) / 2
            y: frame.height - (ps.rail ? 24 : 14) - height
            sliderFocused: frame.sliderFocused
            canReset: true
        }
    }

    // ---- rows ----------------------------------------------------------------------------
    component RowBackground: C.FocusSurface {}
    component SectionHeader: Label {
        property var d
        Layout.fillWidth: true
        Layout.topMargin: 14
        Layout.bottomMargin: 2
        Layout.leftMargin: 6
        text: d ? d.label : ""
        font.pixelSize: 15
        font.weight: Font.DemiBold
        font.letterSpacing: 0.6
        font.capitalization: Font.AllUppercase
        color: T.text3
        property Item focusTarget: null
    }
    component NoteRow: Label {
        id: noteRow
        property var d
        readonly property bool card: !!(d && d.card)
        Layout.fillWidth: true
        Layout.leftMargin: card ? 0 : 8
        Layout.rightMargin: card ? 0 : 8
        text: d ? (typeof d.label === "function" ? d.label() : d.label) : ""
        wrapMode: Text.WordWrap
        lineHeight: card ? 1.2 : 1.3
        font.pixelSize: card ? 18 : 17
        color: card ? T.text : T.text2
        padding: card ? 20 : 0
        leftPadding: card ? (d && d.icon ? 66 : 22) : 0
        background: Rectangle {
            visible: noteRow.card
            radius: T.rRow
            color: noteRow.d && noteRow.d.tone === "good" ? "#173a2a" : T.tile
            C.Icon {
                visible: !!(noteRow.d && noteRow.d.icon)
                x: 22; anchors.verticalCenter: parent.verticalCenter
                width: 30; height: 30
                name: noteRow.d && noteRow.d.icon ? noteRow.d.icon : ""
            }
        }
        property Item focusTarget: null
    }
    component RowText: Column {
        property string title
        property string detail
        spacing: 3
        Text { width: parent.width; text: parent.title; color: T.text; font.pixelSize: 21; font.weight: Font.Medium; elide: Text.ElideRight }
        Text {
            width: parent.width
            visible: text
            text: parent.detail
            color: T.text2; font.pixelSize: 16; lineHeight: 1.15; wrapMode: Text.WordWrap
        }
    }
    // Text entry row (e.g. a custom resolution). ✕ starts editing, ✕ or B finishes.
    component TextRow: RowBackground {
        id: trow
        property var d
        property Item focusTarget: field
        Layout.fillWidth: true
        implicitHeight: 84
        focused: field.activeFocus
        RowLayout {
            anchors.fill: parent
            anchors.leftMargin: 26; anchors.rightMargin: 18
            spacing: 18
            RowText {
                Layout.fillWidth: true
                title: trow.d ? trow.d.label : ""
                detail: trow.d && trow.d.detail ? trow.d.detail : ""
            }
            C.TextField {
                id: field
                Layout.preferredWidth: 200
                horizontalAlignment: Text.AlignRight
                text: trow.d ? String(trow.d.get()) : ""
                // Hidden while focused: the Material field would float it over its top edge.
                placeholderText: !field.activeFocus && trow.d && trow.d.placeholder ? trow.d.placeholder : ""
                inputMethodHints: trow.d && trow.d.inputHint ? trow.d.inputHint : Qt.ImhNone
                echoMode: trow.d && trow.d.secret && trow.d.secret() ? TextInput.Password : TextInput.Normal
                maximumLength: trow.d && trow.d.maxLength ? trow.d.maxLength : 32767
                onEditingFinished: { if (trow.d) { trow.d.set(text); text = Qt.binding(() => trow.d ? String(trow.d.get()) : ""); } }
                Accessible.name: trow.d ? trow.d.label : ""
            }
        }
    }
    component ToggleSwitch: Rectangle {
        property bool on: false
        implicitWidth: 60; implicitHeight: 34
        radius: 17
        color: on ? T.switchOn : T.switchOff
        Behavior on color { ColorAnimation { duration: 180 } }
        Rectangle {
            width: 28; height: 28; radius: 14
            y: 3; x: parent.on ? parent.width - width - 3 : 3
            color: parent.on ? T.knobOn : T.knobOff
            Behavior on x { NumberAnimation { duration: 200; easing.type: Easing.OutCubic } }
        }
    }
    component NavRow: C.Button {
        id: row
        property var d
        property Item focusTarget: row
        readonly property bool isToggle: d && d.type === "toggle"
        readonly property bool on: isToggle && !!d.get()
        readonly property string valueText: {
            if (!d) return "";
            if (d.type === "choice") {
                const o = d.options[d.get()];
                return o ? o.label : "";
            }
            if (d.value) return d.value();
            return "";
        }
        text: d ? d.label : ""
        enabled: !d || !d.enabled || !!d.enabled()
        Layout.fillWidth: true
        implicitHeight: Math.max(84, rowText.implicitHeight + 32)
        leftPadding: 26; rightPadding: 22
        background: RowBackground { focused: row.activeFocus; hovered: row.hovered; opacity: row.enabled ? 1 : 0.5 }
        contentItem: RowLayout {
            spacing: 16
            C.Icon {
                visible: !!(row.d && row.d.icon)
                Layout.preferredWidth: 32; Layout.preferredHeight: 32
                name: row.d && row.d.icon ? row.d.icon : ""
                filled: row.activeFocus
            }
            RowText {
                id: rowText
                Layout.fillWidth: true
                title: row.d ? row.d.label : ""
                detail: !row.d || !row.d.detail ? "" : typeof row.d.detail === "function" ? row.d.detail() : row.d.detail
            }
            Text {
                visible: !row.isToggle && text
                Layout.maximumWidth: row.width * 0.38
                text: row.valueText; color: T.text2; font.pixelSize: 19
                elide: Text.ElideRight
                horizontalAlignment: Text.AlignRight
            }
            C.Icon {
                visible: !row.isToggle && row.d && row.d.type !== "action"
                Layout.preferredWidth: 24; Layout.preferredHeight: 24
                Layout.leftMargin: -10
                name: "chevron"
                color: T.text2
            }
            ToggleSwitch { visible: row.isToggle; on: row.on }
        }
        onClicked: {
            if (!d) return;
            if (d.type === "toggle") d.set(!d.get());
            else if (d.type === "choice") ps.openChoice(d);
            else if (d.type === "page") ps.openPage(d);
            else if (d.type === "action" && d.run) d.run(ps);
        }
        Accessible.name: d ? d.label : ""
    }
    component SliderRow: RowBackground {
        id: srow
        property var d
        property Item focusTarget: slider
        readonly property int decimals: d && d.decimals !== undefined ? d.decimals : 0
        function fmt(v) {
            if (d && d.fmt) return d.fmt(v);
            return Number(v).toFixed(decimals) + (d && d.unit ? " " + d.unit : "");
        }
        Layout.fillWidth: true
        implicitHeight: col.implicitHeight + 32
        focused: slider.activeFocus
        ColumnLayout {
            id: col
            anchors { left: parent.left; right: parent.right; verticalCenter: parent.verticalCenter }
            anchors.leftMargin: 26; anchors.rightMargin: 26
            spacing: 3
            RowLayout {
                Layout.fillWidth: true
                Text { Layout.fillWidth: true; text: srow.d ? srow.d.label : ""; color: T.text; font.pixelSize: 21; font.weight: Font.Medium; elide: Text.ElideRight }
                Text { text: srow.fmt(slider.value); color: T.text; font.pixelSize: 19; font.weight: Font.DemiBold }
            }
            Text {
                Layout.fillWidth: true
                visible: text
                text: {
                    if (!srow.d) return "";
                    const def = srow.d.defText ? srow.d.defText
                        : srow.d.def !== undefined ? qsTr("Default %1.").arg(srow.fmt(srow.d.def)) : "";
                    return [srow.d.detail || "", def].filter(s => s).join(" ");
                }
                color: T.text2; font.pixelSize: 16; lineHeight: 1.15; wrapMode: Text.WordWrap
            }
            Slider {
                id: slider
                Layout.fillWidth: true
                Layout.topMargin: 6
                implicitHeight: 34
                leftPadding: 4; rightPadding: 4
                from: srow.d ? srow.d.from : 0
                to: srow.d ? srow.d.to : 1
                stepSize: srow.d ? srow.d.step : 0.01
                value: srow.d ? srow.d.get() : 0
                focusPolicy: Qt.StrongFocus
                Accessible.name: srow.d ? srow.d.label : ""
                background: Rectangle {
                    x: slider.leftPadding
                    y: slider.topPadding + slider.availableHeight / 2 - height / 2
                    width: slider.availableWidth; height: 5; radius: 3
                    color: "#38ffffff"
                    Rectangle { width: slider.visualPosition * parent.width; height: parent.height; radius: 2; color: "#ffffff" }
                }
                handle: Rectangle {
                    x: slider.leftPadding + slider.visualPosition * slider.availableWidth - width / 2
                    y: slider.topPadding + slider.availableHeight / 2 - height / 2
                    width: 22; height: 22; radius: 11
                    color: "#ffffff"
                    scale: slider.activeFocus ? 1.25 : 1
                    Behavior on scale { NumberAnimation { duration: T.fast } }
                }
                // Coarse steps for the d-pad on very fine ranges; L1/R1 keep the original step.
                readonly property real coarseStep: {
                    const range = to - from;
                    if (range / stepSize <= 120) return stepSize;
                    const raw = range / 100;
                    const p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
                    const m = raw / p;
                    const nice = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
                    return Math.max(stepSize, nice);
                }
                function nudge(delta) {
                    let v = Math.min(to, Math.max(from, value + delta));
                    v = Math.round(v / stepSize) * stepSize;
                    v = Number(v.toFixed(6));
                    if (v === value) return;
                    value = v;
                    if (srow.d) srow.d.set(v);
                }
                onMoved: if (srow.d) srow.d.set(Number(value.toFixed(6)))
                Keys.onPressed: event => {
                    switch (event.key) {
                    case Qt.Key_Left: nudge(-coarseStep); event.accepted = true; break;
                    case Qt.Key_Right: nudge(coarseStep); event.accepted = true; break;
                    case Qt.Key_PageUp: nudge(-stepSize); event.accepted = true; break;
                    case Qt.Key_PageDown: nudge(stepSize); event.accepted = true; break;
                    case Qt.Key_Return:
                    case Qt.Key_Enter:
                        if (srow.d && srow.d.reset) { srow.d.reset(); value = Qt.binding(() => srow.d ? srow.d.get() : 0); }
                        else if (srow.d && srow.d.def !== undefined) { value = srow.d.def; srow.d.set(srow.d.def); }
                        event.accepted = true;
                        break;
                    case Qt.Key_Up:
                    case Qt.Key_Down:
                        if (Nav.handleKey(slider, event, false)) event.accepted = true;
                        break;
                    }
                }
            }
        }
    }
    // Option of a choice page: title, detail, and the selection circle (white with a check
    // when chosen).
    component OptionRow: C.Button {
        id: option
        property string title
        property string detail
        property bool chosen: false
        Layout.fillWidth: true
        implicitHeight: Math.max(84, optionText.implicitHeight + 32)
        leftPadding: 26; rightPadding: 24
        background: RowBackground { focused: option.activeFocus; hovered: option.hovered }
        contentItem: RowLayout {
            spacing: 16
            RowText {
                id: optionText
                Layout.fillWidth: true
                title: option.title
                detail: option.detail
            }
            Rectangle {
                Layout.preferredWidth: 34; Layout.preferredHeight: 34
                radius: 17
                color: option.chosen ? "#ffffff" : "transparent"
                border.width: option.chosen ? 0 : 2
                border.color: "#47ffffff"
                C.Icon {
                    anchors.centerIn: parent
                    visible: option.chosen
                    width: 20; height: 20
                    name: "check"
                    filled: true
                    color: T.pillFocusText
                }
            }
        }
        Accessible.name: title
    }

    // ---- pages ---------------------------------------------------------------------------
    Component {
        id: listPage
        FocusScope {
            id: page
            property string title
            // Array of descriptors, or a function returning one (re-evaluated when the
            // settings it reads change, e.g. the registered console list).
            property var source: []
            readonly property var items: ps.resolve(source)
            property string note
            property bool isRoot: false
            property Item lastFocus: null
            function restoreFocus() {
                if (lastFocus && lastFocus !== page && lastFocus.visible) { lastFocus.forceActiveFocus(Qt.TabFocusReason); return; }
                for (let i = 0; i < rows.count; ++i) {
                    const l = rows.itemAt(i);
                    if (l && l.visible && l.item && l.item.focusTarget) {
                        l.item.focusTarget.forceActiveFocus(Qt.TabFocusReason);
                        return;
                    }
                }
            }
            Connections {
                target: page.Window.window
                function onActiveFocusItemChanged() {
                    const w = page.Window.window;
                    if (!w || !w.activeFocusItem) return;
                    // Remember rows only: the StackView focuses the page itself on push.
                    if (w.activeFocusItem === page) return;
                    let a = w.activeFocusItem;
                    while (a && a !== page) a = a.parent;
                    if (a) page.lastFocus = w.activeFocusItem;
                }
            }
            onActiveFocusChanged: if (activeFocus && Window.window && Window.window.activeFocusItem === page) Qt.callLater(restoreFocus)
            PageFrame {
                anchors.fill: parent
                title: page.title
                // In rail mode the category itself has no back button (Ⓑ goes to the column).
                showBack: !(ps.rail && page.isRoot)
                sliderFocused: {
                    const w = page.Window.window;
                    const f = w ? w.activeFocusItem : null;
                    return !!f && f instanceof Slider;
                }
                Repeater {
                    id: rows
                    model: page.items
                    delegate: Loader {
                        id: rowLoader
                        required property var modelData
                        Layout.fillWidth: true
                        visible: ps.shown(modelData)
                        sourceComponent: modelData.type === "header" ? headerC
                            : modelData.type === "note" ? noteC
                            : modelData.type === "slider" ? sliderC
                            : modelData.type === "text" ? textC : navC
                        Component { id: headerC; SectionHeader { d: rowLoader.modelData } }
                        Component { id: noteC; NoteRow { d: rowLoader.modelData } }
                        Component { id: sliderC; SliderRow { d: rowLoader.modelData } }
                        Component { id: navC; NavRow { d: rowLoader.modelData } }
                        Component { id: textC; TextRow { d: rowLoader.modelData } }
                    }
                }
                NoteRow {
                    Layout.topMargin: 8
                    visible: !!page.note
                    d: ({ label: page.note })
                }
            }
        }
    }

    Component {
        id: choicePage
        FocusScope {
            id: cpage
            property var descriptor
            property int selected: descriptor ? descriptor.get() : -1
            function restoreFocus() {
                const item = options.itemAt(Math.max(0, cpage.selected));
                if (item) item.forceActiveFocus(Qt.TabFocusReason);
            }
            PageFrame {
                anchors.fill: parent
                title: cpage.descriptor ? cpage.descriptor.label : ""
                NoteRow {
                    visible: !!(cpage.descriptor && cpage.descriptor.detail)
                    Layout.bottomMargin: 6
                    d: ({ label: cpage.descriptor && cpage.descriptor.detail ? cpage.descriptor.detail : "" })
                }
                Repeater {
                    id: options
                    model: cpage.descriptor ? cpage.descriptor.options : []
                    OptionRow {
                        required property var modelData
                        required property int index
                        title: modelData.label
                        detail: modelData.detail || ""
                        chosen: index === cpage.selected
                        onClicked: {
                            cpage.descriptor.set(index);
                            cpage.selected = cpage.descriptor.get();
                        }
                    }
                }
                NoteRow {
                    Layout.topMargin: 8
                    visible: !!(cpage.descriptor && cpage.descriptor.note)
                    d: ({ label: cpage.descriptor && cpage.descriptor.note ? cpage.descriptor.note : "" })
                }
            }
        }
    }
}
