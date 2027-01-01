# 0011. The faces are our own drawings, not emoji

- **Status:** accepted, 2027-01-01
- **Constraints:** the page right on every browser from spring 2022 on (ADR 0010), light to download, free to copy (MIT)

## Context

The ten faces are what a person reads and taps most. They were emoji, drawn by the font of the device: each system shows
its own, so the same mood looks different on an iPhone, on Android and on Windows, and the pictures of the README showed
those of Apple, which are not ours to give away. Some devices have no drawing at all: 🥹 came with
[iOS 15.4 and macOS 12.3](https://blog.emojipedia.org/ios-15-4-emoji-changelog/), in spring 2022, and before those an
empty box takes its place, whatever the browser. An emoji is also a picture with its own colors, laid on the color the
page gives to the mood: in a small list the two together are hard to read.

## Options

1. **Keep the emoji.** Nothing to download, and a face we do not choose, missing on some devices.
2. **A free set of emoji,** such as Noto or Twemoji. The same everywhere, but with a license to carry along, and colors
   that are not those of the moods.
3. **Ten drawings of our own.** The same everywhere, each with the shape and the color of its mood. They have to be
   drawn, and weigh a little over 2 kB compressed.

## Decision

Option 3. Each face is a shape that tells the mood by itself, such as a cloud, a drop or a flame, with the eyes and the
mouth that go with it, in a pale disc of the same size for all ten: that is what makes them one family, and keeps them
apart from any color behind them. They are in `FACE_DRAWINGS`, and only `<svg gls-face>` draws them in the page.

## Consequences

- **One drawing for every place.** `npm run pictures` puts the same faces in the header of the README and in the picture
  of a shared link, and a test fails when one of the two is left behind.
- **Emoji stay where there is only text,** each with the shape of its face: in the name of the playlist on Spotify, in
  the copied list, in the form for a wrong face on GitHub. Of these 🪷 is as new as 🥹: on a device from before 2022 the
  name has an empty box in its place.
- **The light on the faces is painted by gradients that the page defines once,** in `<svg gls-face-gradients>`. A
  browser that did not find one would paint the plain color written beside it, and the check on the old browsers would
  say so.
- **The picture is silent for a screen reader:** the name of the mood is always written next to it, or given to the
  button that holds it.
