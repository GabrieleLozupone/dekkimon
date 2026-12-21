# Changelog

## 0.3.1

**Fixes**
- If the console stops answering during a stream (its network cable is pulled, the Wi-Fi drops
  for good), Dekkimon no longer freezes on the last picture until you close it from Steam. After
  10 seconds without the console, the stream ends with "Connection lost" and you are back home.
  Shorter drops still recover as before. Thanks to @cupa
  ([#6](https://github.com/GabrieleLozupone/dekkimon/pull/6)).
- The console you last connected to is listed first and selected when Dekkimon opens, and it
  stays selected after a session ends, also when another console answers on the network first.
  Thanks to @cupa ([#8](https://github.com/GabrieleLozupone/dekkimon/pull/8)).
- A lost connection no longer fills the log with thousands of identical send errors: the first
  one is logged, then a count once per second. Thanks to @cupa
  ([#7](https://github.com/GabrieleLozupone/dekkimon/pull/7)).

## 0.3.0

**A new look**
- The whole app is redrawn in a dark glass style, made for the controller: frosted panels over
  the globe, white pills for the selected action, one focus ring everywhere, and larger text.
  Icons are now Material Symbols, and the text uses the Inter font; both ship with the app.
- During a stream, the quick menu, the picture settings and pop-ups sit on a blurred copy of the
  game instead of a flat dark panel.
- Settings has a category column on the left; moving through it shows each category on the
  right. → or Ⓐ goes into a category, ← or Ⓑ comes back. Choices are marked with a check.
- L1 and R1 switch between Remote Play, Consoles and Settings, also from inside Settings.
- Home: the console's name is the title, and Connect sits at the bottom right, next to the
  controller hints.
- Consoles: larger glass cards with new console illustrations (blue light when on, amber in
  rest mode), and a new "Add console" card.
- Button hints show the Steam Deck's own buttons (Ⓐ Ⓑ Ⓧ Ⓨ, L1, R1); with a PlayStation
  controller they show the PlayStation symbols.
- Every pop-up and dialog (updates, sign-in, PIN, disconnect) uses the same card and buttons.

**Fixes**
- Dekkimon no longer closes right after it starts on a Steam Deck without FFmpeg 8: the package
  now includes the FFmpeg libraries it needs. Thanks to @cupa for the fix
  ([#3](https://github.com/GabrieleLozupone/dekkimon/pull/3)).
- Some games start in SDR when the PS5's TV is off, but not every time, and we don't know the
  cause yet. Settings mention it, so you know to try starting the game with the TV on.

**Updates in the app**
- From now on, Dekkimon tells you when a new version is out, and installs it for you: in Gaming
  Mode too, without Desktop Mode or Konsole. It downloads the release, checks it against the
  release's checksums, and restarts into the new version. You can skip a version, or turn the
  check off in **Settings › General › Updates**.
- To get this version itself, run the installer once more (see
  [Update](https://github.com/GabrieleLozupone/dekkimon/blob/main/docs/install.md#update)).

**HDR on the Steam Deck OLED**
- Tone mapping now keeps midtones as they are and only compresses the highlights (BT.2390). The
  console sends no HDR metadata, and the previous curve also darkened midtones.
- The default peak brightness target is 750 nits, which leaves room for the extra HDR brightness
  Steam adds above about 75% screen brightness.
- Custom tone mapping, gamut mapping and contrast recovery settings are now applied. Before,
  they were ignored.

## 0.2.0

**Streaming**
- Smooth buffer: when Wi-Fi holds the video back for a moment (100–150 ms is common) and then
  delivers it all at once, Dekkimon now keeps a small reserve of frames and plays them at an
  even pace instead of freezing and jumping. The first hold of a bad stretch is still visible;
  the ones after it are hidden. The reserve is zero on a clean network, grows only after a real
  network stall (not when a game drops below 60 fps), and goes back to zero about 15 seconds
  after the network calms down. At most 150 ms; see
  [Smooth streaming › Smooth buffer](https://github.com/GabrieleLozupone/dekkimon/blob/main/docs/network-optimization.md#9-smooth-buffer).

**Interface**
- Remote Play over the internet (through PSN) now uses the same connection screen as at home:
  the globe, the console's name and the current step, instead of a plain spinner.

## 0.1.0

First public release of Dekkimon, based on chiaki-ng 1.10.1.

**New interface**
- Console-style home screen with an animated globe, a consoles screen, and a quick menu.
- New in-stream menu with a connection page (Wi-Fi signal, bitrate, packet loss) and a
  Picture & HDR page.
- Every settings page and dialog was redone for the controller, at the Deck's 1280×800.
- Sign in to PlayStation Network with your phone: scan a QR code on the Deck and sign in on
  the phone.

**Streaming**
- Video no longer stays frozen after a lost frame. A watchdog asks the console for a new key
  frame when the decoder stops producing pictures.
- Larger network receive buffer, so Wi-Fi bursts don't overflow the socket.
- Automatic HDR: HDR only when the screen supports it, otherwise correct SDR colors.

**Steam Deck**
- One-step installer: Steam shortcut, artwork and the recommended Steam Input layout
  (L4 = PS button, R4 = menu, left trackpad click = touchpad).
- Settings are imported once from the pre-release "Chiaki Portal" build.

**Removed**
- Windows, macOS, Android, Nintendo Switch, Flatpak and AppImage builds. Dekkimon is for the
  Steam Deck only.
