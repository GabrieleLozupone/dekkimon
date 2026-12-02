import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Controls.Material

import org.streetpea.chiaking
import "controls" as C
import "controls/Theme.js" as T

Item {
    id: root
    property list<Item> restoreFocusItems
    property bool initialAsk: false
    // Name shown on the connection screen; set by the home screen when connecting.
    property string portalConsoleName: ""
    readonly property bool preferSeparateStreamSettingsWindows: Chiaki.window.runtimeRendererBackend === 1 && Chiaki.session
    property bool useSeparateStreamSettingsWindows: false
    Material.theme: Material.Dark
    Material.accent: "#ffffff"

    function controllerButton(name) {
        let type = "deck";
        for (let i = 0; i < Chiaki.controllers.length; ++i) {
            if (Chiaki.controllers[i].playStation) {
                type = "ps";
                break;
            }
        }
        return "image://svg/button-%1#%2".arg(type).arg(name);
    }
    function grabInput(item) {
        Chiaki.window.grabInput();
        restoreFocusItems.push(Window.window.activeFocusItem);
        if (item)
            item.forceActiveFocus(Qt.TabFocusReason);
    }

    function releaseInput() {
        Chiaki.window.releaseInput();
        let item = restoreFocusItems.pop();
        if (item && item.visible)
            item.forceActiveFocus(Qt.TabFocusReason);
    }

    function autoRegister(auto, host, ps5) {
        if(auto)
            Chiaki.autoRegister()
        else
            showRegistDialog(host, ps5);
    }

    function openDisplaySettings() {
        useSeparateStreamSettingsWindows = preferSeparateStreamSettingsWindows;
        const loader = useSeparateStreamSettingsWindows ? separateDisplaySettingsLoader : displaySettingsLoader;
        if(loader.status == Loader.Ready)
        {
            if(placeboSettingsRect.opacity || displaySettingsRect.opacity || colorMappingSettingsRect.opacity)
                closeDialog();
            displaySettingsRect.opacity = 1.0;
            grabInput(loader);
            if (!loader.item.restoreFocusItem) {
                let item = loader.item.mainItem.nextItemInFocusChain();
                if (item)
                    item.forceActiveFocus(Qt.TabFocusReason);
            } else {
                loader.item.restoreFocusItem.forceActiveFocus(Qt.TabFocusReason);
                loader.item.restoreFocusItem = null;
            }
        }
    }
    function openPlaceboSettings() {
        if (!displaySettingsRect.opacity && !placeboSettingsRect.opacity && !colorMappingSettingsRect.opacity)
            useSeparateStreamSettingsWindows = preferSeparateStreamSettingsWindows;
        const loader = useSeparateStreamSettingsWindows ? separatePlaceboSettingsLoader : placeboSettingsLoader;
        if(loader.status == Loader.Ready)
        {
            if(placeboSettingsRect.opacity || displaySettingsRect.opacity || colorMappingSettingsRect.opacity)
                closeDialog();
            placeboSettingsRect.opacity = 1.0;
            grabInput(loader);
            if (!loader.item.restoreFocusItem) {
                let item = loader.item.mainItem.nextItemInFocusChain();
                if (item)
                    item.forceActiveFocus(Qt.TabFocusReason);
            } else {
                loader.item.restoreFocusItem.forceActiveFocus(Qt.TabFocusReason);
                loader.item.restoreFocusItem = null;
            }
        }
    }

    function closeDialog() {
       if(displaySettingsRect.opacity) {
        displaySettingsRect.opacity = 0.0;
        const loader = useSeparateStreamSettingsWindows ? separateDisplaySettingsLoader : displaySettingsLoader;
        loader.item.restoreFocusItem = Window.window.activeFocusItem;
        releaseInput();
        useSeparateStreamSettingsWindows = false;
       }
       else if(placeboSettingsRect.opacity) {
        placeboSettingsRect.opacity = 0.0;
        const loader = useSeparateStreamSettingsWindows ? separatePlaceboSettingsLoader : placeboSettingsLoader;
        loader.item.restoreFocusItem = Window.window.activeFocusItem;
        releaseInput();
        useSeparateStreamSettingsWindows = false;
       }
       else if(colorMappingSettingsRect.opacity) {
        releaseInput();
        colorMappingSettingsRect.opacity = 0.0;
        const loader = useSeparateStreamSettingsWindows ? separateColorMappingSettingsLoader : colorMappingSettingsLoader;
        loader.item.restoreFocusItem = Window.window.activeFocusItem;
        root.openPlaceboSettings();
       }
       else
        stack.pop();
    }

    function showMainView() {
        if(displaySettingsRect.opacity) {
            displaySettingsRect.opacity = 0.0;
            const loader = useSeparateStreamSettingsWindows ? separateDisplaySettingsLoader : displaySettingsLoader;
            loader.item.restoreFocusItem = Window.window.activeFocusItem;
            releaseInput();
            useSeparateStreamSettingsWindows = false;
        }
        else if(placeboSettingsRect.opacity) {
            placeboSettingsRect.opacity = 0.0;
            const loader = useSeparateStreamSettingsWindows ? separatePlaceboSettingsLoader : placeboSettingsLoader;
            loader.item.restoreFocusItem = Window.window.activeFocusItem;
            releaseInput();
            useSeparateStreamSettingsWindows = false;
        }
        else if(colorMappingSettingsRect.opacity) {
            colorMappingSettingsRect.opacity = 0.0;
            const loader = useSeparateStreamSettingsWindows ? separateColorMappingSettingsLoader : colorMappingSettingsLoader;
            loader.item.restoreFocusItem = Window.window.activeFocusItem;
            releaseInput();
            useSeparateStreamSettingsWindows = false;
        }
        if (stack.depth > 1)
            stack.pop(stack.get(0));
        else
            stack.replace(stack.get(0), mainViewComponent);
    }

    function showStreamView() {
        stack.replace(stack.get(0), streamViewComponent);
    }

    function showPsnView() {
        stack.replace(stack.get(0), psnViewComponent, {}, StackView.Immediate)
    }

    // Snapshot of the home screen, shown blurred behind full-screen dialogs (DialogView). The
    // StackView hides the view underneath once a dialog is pushed, so it is taken just before.
    // Not during a stream: the video is drawn by libplacebo, outside the QML scene.
    property url dialogBackdrop: ""

    // Frosted glass over the video (QmlMainWindow::setVideoBlurRect): one rectangle at a time,
    // chosen here. A full-screen dialog over the stream blurs everything; the in-stream
    // picture settings their panel; otherwise the stream menu (set by StreamView).
    property rect streamMenuBlurRect: Qt.rect(0, 0, 0, 0)
    // Open modal pop-ups (counted by controls/Backdrop.qml).
    property int modalBlurCount: 0
    readonly property rect videoBlurRect: {
        if (!Chiaki.session)
            return Qt.rect(0, 0, 0, 0);
        if (stack.depth > 1 || modalBlurCount > 0)
            return Qt.rect(0, 0, root.width, root.height);
        for (const r of [displaySettingsRect, placeboSettingsRect, colorMappingSettingsRect])
            if (r.visible)
                return Qt.rect(r.x, r.y, r.width, r.height);
        return streamMenuBlurRect;
    }
    onVideoBlurRectChanged: {
        if (typeof Chiaki.window.setVideoBlurRect === "function")
            Chiaki.window.setVideoBlurRect(videoBlurRect.x, videoBlurRect.y, videoBlurRect.width, videoBlurRect.height);
    }
    function pushDialog(component, properties) {
        // Only the background (the home globe), as in the prototype: not the home's text.
        const view = stack.depth === 1 ? stack.get(0) : null;
        const below = view && view.backdropItem ? view.backdropItem : view;
        if (!below || Chiaki.session || !below.visible
                || !below.grabToImage(result => { root.dialogBackdrop = result.url; stack.push(component, properties || {}); },
                                      Qt.size(Math.round(below.width / 2), Math.round(below.height / 2)))) {
            if (stack.depth === 1) root.dialogBackdrop = "";
            stack.push(component, properties || {});
        }
    }

    // Home / Consoles / Settings tabs (L1 / R1 from Settings goes back to the other two).
    function showHomeTab(tab) {
        if (stack.depth > 1)
            stack.pop(stack.get(0));
        const view = stack.get(0);
        if (view && typeof view.showTab === "function")
            view.showTab(tab);
    }

    function showManualHostDialog() {
        pushDialog(manualHostDialogComponent);
    }

    function showConfirmDialog(title, text, callback, rejectCallback = null) {
        confirmDialog.title = title;
        confirmDialog.text = text;
        confirmDialog.callback = callback;
        confirmDialog.rejectCallback = rejectCallback;
        confirmDialog.restoreFocusItem = Window.window.activeFocusItem;
        confirmDialog.open();
    }

    function showInfoDialog(title, text) {
        infoDialog.title = title;
        infoDialog.text = text;
        infoDialog.restoreFocusItem = Window.window.activeFocusItem;
        infoDialog.open();
    }

    function showRendererFallbackDialog(reason) {
        showInfoDialog(qsTr("Renderer Fallback"),
                       qsTr("Vulkan renderer is unavailable and Dekkimon switched to OpenGL.\n\nReason: %1").arg(reason));
    }

    function showRemindDialog(title, text, remotePlay, callback) {
        remindDialog.title = title;
        remindDialog.text = text;
        remindDialog.remotePlay = remotePlay;
        remindDialog.callback = callback;
        remindDialog.restoreFocusItem = Window.window.activeFocusItem;
        remindDialog.open();
    }


    function showRegistDialog(host, ps5) {
        pushDialog(registDialogComponent, {host: host, ps5: ps5});
    }

    // No category: open on the category list. With a category: open that category directly.
    function showSettingsDialog(category = -1) {
        pushDialog(settingsDialogComponent, { initialCategory: category });
    }

    function showDisplaySettingsDialog() {
        pushDialog(displaySettingsDialogComponent);
    }

    function showPlaceboSettingsDialog() {
        pushDialog(placeboSettingsDialogComponent);
    }

    function showPlaceboColorMappingDialog() {
        if(placeboSettingsRect.opacity)
        {
            root.closeDialog();
            useSeparateStreamSettingsWindows = preferSeparateStreamSettingsWindows;
            const loader = useSeparateStreamSettingsWindows ? separateColorMappingSettingsLoader : colorMappingSettingsLoader;
            if(loader.status == Loader.Ready)
            {
                grabInput(loader);
                colorMappingSettingsRect.opacity = 1.0;
                if (!loader.item.restoreFocusItem) {
                    let item = loader.item.mainItem.nextItemInFocusChain();
                    if (item)
                        item.forceActiveFocus(Qt.TabFocusReason);
                } else {
                    loader.item.restoreFocusItem.forceActiveFocus(Qt.TabFocusReason);
                    loader.item.restoreFocusItem = null;
                }
            }
        }
        else
            pushDialog(placeboColorMappingDialogComponent);
    }

    function showProfileDialog() {
        pushDialog(profileDialogComponent)
    }

    function showConsolePinDialog(consoleIndex) {
        pushDialog(consolePinDialogComponent, {consoleIndex: consoleIndex});
    }

    function showSteamShortcutDialog(fromReminder) {
        pushDialog(steamShortcutDialogComponent, {fromReminder: fromReminder});
    }

    // PSN sign-in starts with the phone/QR screen; it can switch to the on-device flow.
    function showPSNTokenDialog(psnurl, expired) {
        pushDialog(psnPhoneSignInComponent, {psnurl: psnurl, expired: expired});
    }
    function showPSNTokenDialogClassic(psnurl, expired) {
        stack.replace(psnTokenDialogComponent, {psnurl: psnurl, expired: expired});
    }

    function showControllerMappingDialog() {
        pushDialog(controllerMappingDialogComponent)
    }

    // In-app updates: offer them on the home screens, never over a stream. A check the user
    // started from Settings also reports "up to date" and errors.
    function maybeShowUpdate() {
        const u = Chiaki.updater;
        if (updateDialog.opened || Chiaki.session)
            return;
        const s = u.state;
        if (s === ChiakiUpdater.Available || s === ChiakiUpdater.Ready
                || (u.interactive && s !== ChiakiUpdater.Idle))
            updateDialog.open();
    }

    Connections {
        target: Chiaki.updater
        function onStateChanged() { root.maybeShowUpdate(); }
    }

    Connections {
        target: Chiaki
        function onSessionChanged() {
            if (Chiaki.session) {
                // A stream started (e.g. auto-connect): get out of the way; a download goes on.
                if (updateDialog.opened && Chiaki.updater.state !== ChiakiUpdater.Installing)
                    updateDialog.close();
            } else {
                root.maybeShowUpdate();
            }
        }
    }

    // Check a few seconds after start, so it doesn't compete with console discovery.
    Timer {
        interval: 4000
        running: Chiaki.updater.supported && Chiaki.settings.updateCheck
        onTriggered: Chiaki.updater.check(false)
    }

    Component.onCompleted: {
        if (Chiaki.session)
            stack.replace(stack.get(0), streamViewComponent, {}, StackView.Immediate);
        else if (Chiaki.autoConnect)
            stack.replace(stack.get(0), autoConnectViewComponent, {}, StackView.Immediate);
    }

    Pane {
        anchors.fill: parent
        visible: !Chiaki.window.hasVideo && !Chiaki.window.keepVideo
    }

    StackView {
        id: stack
        anchors.fill: parent
        hoverEnabled: false
        initialItem: mainViewComponent
        font.pixelSize: 20

        replaceEnter: Transition {
            PropertyAnimation {
                property: "opacity"
                from: 0.01
                to: 1.0
                duration: 200
            }
        }

        // Keep the outgoing view opaque while the incoming one fades in over it: cross-fading
        // both would let whatever is underneath (the video layer) show through mid-transition.
        replaceExit: Transition {
            PauseAnimation { duration: 200 }
        }
    }

    Rectangle {
        id: placeboSettingsRect
        opacity: 0.0
        visible: opacity && !useSeparateStreamSettingsWindows
        height: parent.height
        width: parent.width
        anchors.top: parent.top
        anchors.horizontalCenter: parent.horizontalCenter
        color: "transparent"
        Loader {
            anchors.fill: parent
            id: placeboSettingsLoader
            sourceComponent: placeboSettingsDialogComponent
        }
    }
    Rectangle {
        id: displaySettingsRect
        opacity: 0.0
        anchors.top: parent.top
        anchors.horizontalCenter: parent.horizontalCenter
        height: parent.height
        width: parent.width
        visible: opacity && !useSeparateStreamSettingsWindows
        color: "transparent"
        Loader {
            anchors.fill: parent
            id: displaySettingsLoader
            sourceComponent: displaySettingsDialogComponent
        }
    }
    Rectangle {
        id: colorMappingSettingsRect
        anchors.top: parent.top
        anchors.horizontalCenter: parent.horizontalCenter
        opacity: 0.0
        height: parent.height
        width: parent.width
        visible: opacity && !useSeparateStreamSettingsWindows
        color: "transparent"
        Loader {
            anchors.fill: parent
            id: colorMappingSettingsLoader
            sourceComponent: placeboColorMappingDialogComponent
        }
    }

    Window {
        id: separateDisplaySettingsWindow
        visible: useSeparateStreamSettingsWindows && displaySettingsRect.opacity > 0.0
        transientParent: Chiaki.window
        flags: Qt.Dialog | Qt.FramelessWindowHint
        color: Material.background
        modality: Qt.NonModal
        x: Math.round(root.mapToGlobal(0, 0).x)
        y: Math.round(root.mapToGlobal(0, 0).y)
        width: Math.round(root.width)
        height: separateDisplaySettingsLoader.item ? Math.min(Math.round(root.height), Math.round(separateDisplaySettingsLoader.item.gridHeight + 140)) : 500
        onVisibleChanged: if (visible) requestActivate()

        Shortcut {
            sequence: "Ctrl+O"
            onActivated: root.closeDialog()
        }

        Shortcut {
            sequence: StandardKey.Cancel
            onActivated: root.closeDialog()
        }

        Loader {
            anchors.fill: parent
            id: separateDisplaySettingsLoader
            sourceComponent: displaySettingsDialogComponent
        }
    }

    Window {
        id: separatePlaceboSettingsWindow
        visible: useSeparateStreamSettingsWindows && placeboSettingsRect.opacity > 0.0
        transientParent: Chiaki.window
        flags: Qt.Dialog | Qt.FramelessWindowHint
        color: Material.background
        modality: Qt.NonModal
        x: Math.round(root.mapToGlobal(0, 0).x)
        y: Math.round(root.mapToGlobal(0, 0).y)
        width: Math.round(root.width)
        height: Math.min(Math.round(root.height), 650)
        onVisibleChanged: if (visible) requestActivate()

        Shortcut {
            sequence: "Ctrl+O"
            onActivated: root.closeDialog()
        }

        Shortcut {
            sequence: StandardKey.Cancel
            onActivated: root.closeDialog()
        }

        Loader {
            anchors.fill: parent
            id: separatePlaceboSettingsLoader
            sourceComponent: placeboSettingsDialogComponent
        }
    }

    Window {
        id: separateColorMappingSettingsWindow
        visible: useSeparateStreamSettingsWindows && colorMappingSettingsRect.opacity > 0.0
        transientParent: Chiaki.window
        flags: Qt.Dialog | Qt.FramelessWindowHint
        color: Material.background
        modality: Qt.NonModal
        x: Math.round(root.mapToGlobal(0, 0).x)
        y: Math.round(root.mapToGlobal(0, 0).y)
        width: Math.round(root.width)
        height: Math.min(Math.round(root.height), 600)
        onVisibleChanged: if (visible) requestActivate()

        Shortcut {
            sequence: "Ctrl+O"
            onActivated: root.closeDialog()
        }

        Shortcut {
            sequence: StandardKey.Cancel
            onActivated: root.closeDialog()
        }

        Loader {
            anchors.fill: parent
            id: separateColorMappingSettingsLoader
            sourceComponent: placeboColorMappingDialogComponent
        }
    }
    Rectangle {
        anchors {
            bottom: parent.bottom
            horizontalCenter: parent.horizontalCenter
            bottomMargin: 30
        }
        // Toast card: dark, with a warm accent bar so errors read as errors.
        color: "#c71a1d25"
        border.width: 1
        border.color: "#1fffffff"
        width: Math.min(root.width - 80, errorLayout.implicitWidth + 64)
        height: errorLayout.implicitHeight + 36
        radius: 22
        opacity: errorHideTimer.running ? 0.97 : 0.0
        Rectangle {
            anchors { left: parent.left; top: parent.top; bottom: parent.bottom; margins: 14 }
            width: 4; radius: 2
            color: "#ff8a7a"
        }

        Behavior on opacity { NumberAnimation { duration: 500 } }

        ColumnLayout {
            id: errorLayout
            anchors.centerIn: parent

            Label {
                id: errorTitleLabel
                Layout.alignment: Qt.AlignCenter
                font.pixelSize: 20
                color: "#ffffff"
            }

            Label {
                id: errorTextLabel
                Layout.alignment: Qt.AlignCenter
                Layout.maximumWidth: root.width - 160
                horizontalAlignment: Text.AlignHCenter
                wrapMode: Text.WordWrap
                font.pixelSize: 16
                color: "#c9c5d8"
            }
        }

        Timer {
            id: errorHideTimer
            interval: 3500
        }
    }

    Dialog {
        id: infoDialog
        property alias text: infoDialogLabel.text
        property Item restoreFocusItem
        parent: Overlay.overlay
        width: Math.min(root.width - 80, 720)
        x: Math.round((root.width - width) / 2)
        y: Math.round((root.height - height) / 2)
        modal: true
        padding: 32
        topPadding: 8
        Overlay.modal: C.Backdrop { source: root.contentItem || root }
        background: C.GlassBackground { radius: T.rCard; source: Chiaki.session ? null : (root.contentItem || root); sourceRect: Qt.rect(infoDialog.x, infoDialog.y, infoDialog.width, infoDialog.height); tint: T.glassModal; solidTint: T.glassModalSolid }
        header: Label {
            text: infoDialog.title
            topPadding: 34; leftPadding: 36; rightPadding: 36; bottomPadding: 4
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.WordWrap
            font.pixelSize: 31
            font.weight: Font.Medium
            color: T.text
        }
        onOpened: infoOkButton.forceActiveFocus(Qt.TabFocusReason)
        onClosed: {
            if (restoreFocusItem)
                restoreFocusItem.forceActiveFocus(Qt.TabFocusReason);
        }

        ColumnLayout {
            width: parent.width
            spacing: 26
            Keys.onEscapePressed: infoDialog.close()

            Label {
                id: infoDialogLabel
                Layout.fillWidth: true
                horizontalAlignment: Text.AlignHCenter
                wrapMode: Text.WordWrap
                font.pixelSize: 20
                lineHeight: 1.3
                color: T.text2
            }

            C.DialogButton {
                id: infoOkButton
                Layout.alignment: Qt.AlignHCenter
                text: qsTr("OK")
                glyph: "cross"
                onClicked: infoDialog.close()
            }
        }
    }

    ConfirmDialog {
        id: confirmDialog
    }

    UpdateDialog {
        id: updateDialog
    }

    RemindDialog {
        id: remindDialog
    }

    Connections {
        target: Chiaki

        function onSessionChanged() {
            if (Chiaki.session)
                root.showStreamView();
        }

        function onShowPsnView() {
            root.showPsnView();
        }

        function onPsnCredsExpired() {
            Chiaki.settings.psnRefreshToken = ""
            Chiaki.settings.psnAuthToken = ""
            Chiaki.settings.psnAuthTokenExpiry = ""
            Chiaki.settings.psnAccountId = ""
            Chiaki.settings.psnOnlineId = ""
            root.showPSNTokenDialog(true);
        }

        function onError(title, text) {
            errorTitleLabel.text = title;
            errorTextLabel.text = text;
            errorHideTimer.start();
        }

        function onRegistDialogRequested(host, ps5, duid) {
            if(!duid)
                showRegistDialog(host, ps5);
            else
            {
                if(ps5)
                    root.showConfirmDialog(qsTr("Registration Type"), qsTr("Would you like to use automatic registration?"), () => root.autoRegister(true, host, ps5), () => root.autoRegister(false, host, ps5))
                else
                    root.showConfirmDialog(qsTr("Registration Type"), qsTr("Would you like to use automatic registration (must be main PS4 console registered to your PSN)?"), () => root.autoRegister(true, host, ps5), () => root.autoRegister(false, host, ps5))
            }
        }

        function onWakeupStartInitiated() {
            stack.replace(stack.get(0), autoConnectViewComponent, {}, StackView.Immediate);
        }
    }

    Component {
        id: mainViewComponent
        MainView { }
    }

    Component {
        id: streamViewComponent
        StreamView { }
    }

    Component {
        id: autoConnectViewComponent
        AutoConnectView { }
    }

    Component {
        id: psnViewComponent
        PsnView {}
    }

    Component {
        id: manualHostDialogComponent
        ManualHostDialog { }
    }

    Component {
        id: settingsDialogComponent
        SettingsDialog { }
    }

    Component {
        id: displaySettingsDialogComponent
        DisplaySettingsDialog { }
    }

    Component {
        id: placeboSettingsDialogComponent
        PlaceboSettingsDialog { }
    }

    Component {
        id: placeboColorMappingDialogComponent
        PlaceboColorMappingDialog { }
    }

    Component {
        id: profileDialogComponent
        ProfileDialog { }
    }

    Component {
        id: consolePinDialogComponent
        ConsolePinDialog { }
    }

    Component {
        id: steamShortcutDialogComponent
        SteamShortcutDialog { }
    }

    Component {
        id: psnTokenDialogComponent
        PSNTokenDialog { }
    }

    Component {
        id: psnPhoneSignInComponent
        PSNPhoneSignIn { }
    }

    Component {
        id: registDialogComponent
        RegistDialog { }
    }

    Component {
        id: controllerMappingDialogComponent
        ControllerMappingDialog { }
    }
}
