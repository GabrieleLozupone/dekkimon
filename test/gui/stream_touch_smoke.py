"""Touch console overlay smoke test. Run with uv run --with PySide6 python test/gui/stream_touch_smoke.py."""

import os
import sys
import tempfile
from pathlib import Path

os.environ["QT_QPA_PLATFORM"] = "offscreen"
os.environ["QT_QUICK_BACKEND"] = "software"
os.environ["QT_QUICK_CONTROLS_STYLE"] = "Material"

from PySide6.QtCore import QPointF, Qt, QUrl
from PySide6.QtGui import QFont, QGuiApplication
from PySide6.QtQml import QQmlApplicationEngine
from PySide6.QtQuick import QQuickItem
from PySide6.QtTest import QTest


def test_touch_controls():
    repo = Path(__file__).resolve().parents[2]
    app = QGuiApplication([])
    if sys.platform == "darwin":
        app.setFont(QFont("Helvetica", 12))

    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        module = root / "org/streetpea/chiaking"
        module.mkdir(parents=True)
        (module / "qmldir").write_text("module org.streetpea.chiaking\nsingleton Chiaki 1.0 Chiaki.qml\n")
        (module / "Chiaki.qml").write_text("""
pragma Singleton
import QtQuick
QtObject {
    enum ConsoleButton { PS, Up, Down, Left, Right, Confirm, Back }
    property string lastAction
    function stopSession(sleep) { lastAction = sleep ? "rest" : "disconnect"; }
    function sessionPressConsoleButton(button) { lastAction = "button " + button; }
}
""")
        source = (repo / "gui/src/qml/StreamTouchControls.qml").read_text()
        (root / "StreamTouchControls.qml").write_text(source.replace("qrc:/icons/", (repo / "gui/res").as_uri() + "/"))
        (root / "Preview.qml").write_text("""
import QtQuick
import org.streetpea.chiaking
Window {
    width: 1280
    height: 800
    visible: true
    readonly property string action: Chiaki.lastAction
    signal streamTouchActivity()
    onStreamTouchActivity: overlay.revealForTouch()
    StreamTouchControls {
        id: overlay
        objectName: "touchControls"
        anchors.top: parent.top
        anchors.right: parent.right
        anchors.margins: 16
    }
}
""")
        engine = QQmlApplicationEngine()
        warnings = []
        engine.warnings.connect(lambda items: warnings.extend(item.toString() for item in items))
        engine.addImportPath(directory)
        engine.load(QUrl.fromLocalFile(str(root / "Preview.qml")))
        assert engine.rootObjects(), warnings
        window = engine.rootObjects()[0]
        overlay = window.findChild(QQuickItem, "touchControls")
        device = QTest.createTouchDevice()
        QTest.qWait(100)

        def descendants(item):
            for child in item.childItems():
                yield child
                yield from descendants(child)

        def button_position(label):
            button = next(item for item in descendants(overlay)
                          if item.isVisible() and item.property("text") == label and item.property("down") is not None)
            return button.mapToScene(QPointF(button.width() / 2, button.height() / 2)).toPoint()

        def tap(label):
            point = button_position(label)
            QTest.touchEvent(window, device).press(0, point, window).commit()
            QTest.touchEvent(window, device).release(0, point, window).commit()
            QTest.qWait(50)

        assert not overlay.isVisible()
        QTest.mouseMove(window, QPointF(100, 100).toPoint())
        QTest.qWait(50)
        assert not overlay.isVisible()
        window.streamTouchActivity.emit()
        assert overlay.isVisible()
        QTest.qWait(4200)
        assert not overlay.isVisible()
        window.streamTouchActivity.emit()
        assert overlay.isVisible()

        tap("Console")
        assert overlay.property("expanded")
        tap("Open console power menu")
        assert window.property("action") == "button 0"
        tap("→")
        assert window.property("action") == "button 4"
        tap("Confirm")
        assert window.property("action") == "button 5"
        tap("Back")
        assert window.property("action") == "button 6"
        tap("Close console controls")

        tap("Console")
        tap("Put console in rest mode")
        assert window.property("action") == "rest"
        assert not overlay.isVisible()
        overlay.setProperty("available", False)
        window.streamTouchActivity.emit()
        assert not overlay.isVisible()
        overlay.setProperty("available", True)
        assert not overlay.isVisible()
        window.streamTouchActivity.emit()
        QTest.mouseClick(window, Qt.LeftButton, Qt.NoModifier, button_position("Console"))
        QTest.qWait(50)
        tap("Disconnect Remote Play")
        assert window.property("action") == "disconnect"
        assert not warnings, "\n".join(warnings)


if __name__ == "__main__":
    test_touch_controls()
    print("PASS: reveal on touch activity, idle hiding, power navigation, rest mode, and disconnect.")
