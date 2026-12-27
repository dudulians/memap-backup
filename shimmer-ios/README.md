# Shimmer for iPhone

The game itself is the page in `../prototypes/quiet-night`. `prepare.sh` packs it with the font and the nature loops into
`Shimmer/Web`, so the app needs no network at all. The Swift part adds what a page can't have on an iPhone: Core Haptics,
drawings kept as files, saving to Photos, tilt, and a sleep timer that goes on after the screen locks.

- `check-simulator.sh` builds it, colors with a scripted finger and restarts it (GitHub Actions runs this on every push)
- TestFlight: Codemagic, workflow "Shimmer iOS — TestFlight" in `../codemagic.yaml`
- messages between the page and the app: `native.js` on one side, `GameView.swift` on the other

## Where the pictures come from

- `calm.js`: the soft pictures, written as code. `art.js`: the drawn pages, packed by `build-art.py`.
- `looks.js`: the palettes of the finished examples. After changing one, run `node build-show.cjs` to redraw `show.js`, the row at the top of the gallery.
