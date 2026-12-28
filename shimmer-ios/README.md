# Comfy Canvas for iPhone

The app was called Shimmer at first: the folders, the Xcode project and the keys of saved drawings still say so.

The game itself is the page in `../prototypes/quiet-night`. `prepare.sh` packs it with the font and the nature loops into
`Shimmer/Web`, so the app needs no network at all. The Swift part adds what a page can't have on an iPhone: Core Haptics,
drawings kept as files, saving to Photos, tilt, and a sleep timer that goes on after the screen locks.

- `check-simulator.sh` builds it, colors with a scripted finger and restarts it (GitHub Actions runs this on every push)
- TestFlight: Codemagic, workflow "Comfy Canvas iOS — TestFlight" in `../codemagic.yaml`
- messages between the page and the app: `native.js` on one side, `GameView.swift` on the other

## Where the pictures come from

- `calm.js`: the first pictures, written as code; no longer in the library, kept so that works begun on them open from My art. `art.js`: the drawn pages, packed by `build-art.py`.
- `looks.js`: the palettes of the finished examples. After changing one, run `node build-show.cjs` to redraw `show.js`, the covers of the library.
