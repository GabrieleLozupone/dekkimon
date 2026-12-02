.pragma library
// Dekkimon glass style: the values of design/ui-prototype/style.css, for QML.
// import "controls/Theme.js" as T   (or "Theme.js" inside controls/)

// Text
var text = "#f5f6f9";
var text2 = "#a3a7b1";        // secondary (64% white over the glass)
var text3 = "#71757f";        // section labels, hints

// Surfaces. "glass" is drawn over a blurred background; "glassSolid" where nothing can be
// blurred (over the video, which libplacebo draws under the QML layer).
var glass = "#cc07080c";      // 80% near-black: the blur only hints at what is behind
var glassSolid = "#f205060a";
var glassModal = "#d90a0b10";  // 85% near-black
var glassModalSolid = "#f708090d";
var scrim = "#61040609";
var line = "#1affffff";        // 10% white hairline
var lineStrong = "#1fffffff";

// Tiles and rows inside a panel
var tile = "#13ffffff";        // ~7.5% white
var tileHover = "#1cffffff";
var tileFocus = "#2bffffff";   // ~17% white
var ring = "#ebffffff";        // focus ring
var halo = "#12ffffff";        // soft glow around the ring

// Pills: focused = white with dark text
var pill = "#13ffffff";
var pillFocus = "#ffffff";
var pillFocusText = "#0c0e13";

// Switches: on = white track with a dark knob (no brand colour)
var switchOn = "#f4f5f8";
var switchOff = "#33ffffff";
var knobOn = "#15181f";
var knobOff = "#d9dce3";

// Status
var good = "#46d483";
var warn = "#f3b443";
var bad = "#ff8a80";

// Radii
var rTile = 18;
var rRow = 16;
var rCard = 28;

// Blur radius for MultiEffect (0..1 maps to blurMax)
var blurMax = 48;

// Sizes (Deck, 1280x800)
var rowHeight = 84;
var quickRowHeight = 78;
var tileHeight = 164;
var pillHeight = 64;
var titleSize = 21;
var detailSize = 16;
var valueSize = 19;

// Fonts
var iconFont = "Material Symbols Rounded";

// Animation
var fast = 140;
var normal = 220;
