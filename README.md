# Latch

Latch is a browser platformer with a world that curves up at the edges. Jump onto switches to raise the next set of platforms, then work your way across to the next switch.

[Play Latch](https://david-wolgemuth.github.io/latch/)

<img src="docs/images/gameplay.png" width="340" alt="Latch gameplay with a curved pink world, raised platforms, and touch controls">

The screenshots show a development build, so the control layout may differ from the hosted game.

## How to play

- Use the on-screen **←** and **→** buttons to start moving or reverse direction. You keep moving after letting go.
- Tap **↑** for a short jump or hold it for a higher one. **↓** slows you down and drops you faster while airborne.
- Start with the ground switch. Landing on it raises the first platform group. Follow the switches through the rest of the level.

## Level editing

<img src="docs/images/level-editor.png" width="300" alt="Latch Level tab showing a side-scrolling map of platform groups and position and size controls">

1. Open **☰ → Level** and scroll the map horizontally. **G1–G5** mark platform groups. Darker platforms are active.
2. Tap a platform to select it. Drag it on the map or use the arrow buttons to move it. **W−/W+** change its width and **H−/H+** change its height. The editor snaps to whole world units.
3. Open a group below the map to add or remove platforms, choose which switch activates the group, or move the group’s button to a different platform where supported.
4. Use **Return to ground** if an edit leaves the player stuck.

Level edits apply immediately and persist in the same browser. Switch progress resets when the page reloads.

## Configuration options

<img src="docs/images/settings.png" width="300" alt="Latch Settings tab with sliders for platform dimensions, ground button position, and rise speed">

Open **☰ → Settings** to tune the game while you play. **Panel opacity** adjusts the overlay from 20% to 100%. **Screenshot** applies the reference preset to selected settings. The ranges below describe the sliders. The ten movement and scale controls with **−/+** buttons can go beyond some of those ranges.

### Player movement

| Option | Range or values | What it changes |
| --- | --- | --- |
| Starting speed | 0 to 1 canvas widths/s | Minimum horizontal speed on starting or after a collision. |
| Acceleration | 0 to 2 canvas widths/s² | Increase in horizontal speed per second. There is no speed cap. |
| Pivot retention | 0 to 1 fraction | Fraction of speed retained when reversing direction. |
| Gravity | 0.01 to 10 canvas heights/s² | Downward acceleration relative to the canvas height. |
| Tap jump height | 0 to 5 units | Approximate jump height when up is released quickly. |
| Held jump height | 0 to 5 units | Approximate maximum jump height while up is held. |
| Player width | 0.1 to 3 units | Player width in world units. |
| Player height | 0.1 to 4 units | Player height in world units. |

### World and objects

| Option | Range or values | What it changes |
| --- | --- | --- |
| Unit width limit | 0.005 to 0.15 screen widths | The world unit cannot exceed this fraction of the canvas width. |
| Unit height limit | 0.005 to 0.15 screen heights | The world unit cannot exceed this fraction of the canvas height. The smaller limit is used. |
| Button width | 0.1 to 10 units | Width shared by the ground switch and platform switches. |
| Button height | 0.05 to 5 units | Height shared by the ground switch and platform switches. |
| Group 1 platform right edge | -500 to 500 units | Position of the Group 1 platform right edge relative to the starting point. |
| Ground button position | -3 to 3 screen widths | Position of the ground button relative to the starting point. |
| Group 1 platform width | 1 to 60 units | Width of the Group 1 platform. Its right edge stays fixed. |
| Group 1 platform height | 0.1 to 20 units | Thickness of the first main platform. |
| Group 1 platform lift | 0 to 20 units | Ground clearance beneath the Group 1 platform. |
| Group 2 platform width | 1 to 60 units | Width of the Group 2 platform. |
| Group 2 platform height | 0.1 to 20 units | Thickness of the second main platform. |
| Group 2 platform lift | 0 to 20 units | Ground clearance under the Group 2 platform. |
| Platform rise speed | 0.01 to 10 per second | How quickly an activated platform group rises into place. |
| Ruler spacing | 0.25 to 20 units | Distance between adjacent ruler marks. |
| Major ruler interval | 1 to 50 marks | Every this many marks is longer and thicker. |

### Camera and display

| Option | Range or values | What it changes |
| --- | --- | --- |
| Camera mode | Centered, Look ahead | Centered follows the player. Look-ahead shifts the player away from the direction of travel. |
| Look-ahead easing | 0 to 50 per second | How quickly the look-ahead camera approaches its target. |
| Ground level | 0.1 to 0.98 fraction of canvas height | Unprojected ground position as a fraction of canvas height. |
| Curve projection | Perpendicular, Unfolded, Pivot | Perpendicular follows the ground normal. Unfolded keeps slices upright. Pivot points objects toward a shared adjustable point. |
| Pivot horizontal position | -1 to 2 screen width | Resting horizontal position of the pivot. It can extend beyond either screen edge. Used in pivot mode. |
| Pivot speed response | 0 to 3 strength | How strongly movement speed shifts the pivot toward the direction of travel. Zero turns the effect off. |
| Pivot vertical position | -2 to 0 screen heights | Vertical position of the pivot relative to the top of the canvas. It stays above the visible ground. Used in pivot mode. |
| Pivot reach | 0.5 to 3 fraction | Controls how far above the ground objects converge. Higher values make the perspective shallower. Used in pivot mode. |
| Curve power | 1 to 12 power | Higher values flatten the center of the curved ground. |
| Curve width | 0.7 to 1.5 fraction | Wider values keep more of the center flat and move the steep sides outward. |
| Curve depth | 0.1 to 1.5 fraction | Controls how high the sides rise relative to the ground. |
| Perspective compression | 0 to 50 strength | How much farther into the world the edges can show. |
| Near field | 0 to 0.8 screen fraction | How much of the view around the player retains its natural scale before edge compression begins. |
| Compression power | 1 to 50 power | Base strength of edge concentration. Effective power also increases with curve power. |
| Sky | Color picker | Background color. |
| Ground | Color picker | Ground color. |
| Objects | Color picker | Platform and button color. |
| Player and ruler | Color picker | Color of the player and ruler marks. |

## Run locally

With Node.js installed, run `npm run serve` from the repository and open [localhost:8888](http://localhost:8888). Use `npm run dev` for watch mode and browser reloads.

Settings and level edits are saved in browser storage on GitHub Pages and when running locally. The Node server also supports **Save to server**, which writes a JSON snapshot to `saved-configs/`. **Saved files** lists those snapshots. GitHub Pages serves the game as static files, so server snapshots need the Node server.
