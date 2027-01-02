# 0010. Every browser from spring 2022 on, tested on the browsers of that time

- **Status:** accepted, 2027-01-01
- **Constraints:** one page for everybody, with no server that could choose what to send (ADR 0003); Angular 22 (ADR
  0002), which promises only [the browsers of the last 30 months](https://angular.dev/reference/versions)

## Context

The page looked wrong on an old Mac. All its colors were written with `light-dark()`, which came with Firefox 120,
Chrome 123 and Safari 17.5, at the end of 2023 and in 2024. A browser that does not know a function drops the rule in
silence: without that one the page has no cards, and no shape around its buttons. An old Safari does not read
`(width >= 960px)` either, and shows the layout of a phone on a computer. The scripts work all the same, and no test
could see it, as they all run on today's browsers.

An old computer often cannot have a newer browser: Safari stops at 15.6 on the macOS of 2019, and Chrome at 116 on those
of 2017 and 2018. In the data of [caniuse](https://caniuse.com/mdn-css_types_color_light-dark) 92.8% of people had a
browser that knows `light-dark()`.

## Options

1. **Leave the page as it is.** Nothing to do, and one person in fourteen sees it broken.
2. **Browsers from spring 2022 on:** Safari 15.4, Chrome and Edge 100, Firefox 100. They are 97.1% of people. The
   scripts have nothing newer than them: only the style has to change.
3. **Browsers from 2020 on.** One more person in a thousand, and the scripts would have to change too: Safari 14 has no
   `Array.prototype.at()`, for example.

## Decision

Option 2. The versions are in `.browserslistrc`, and Angular's build writes styles and scripts for them: for example it
turns `(width >= 960px)` into `(min-width: 960px)`. What it cannot rewrite is not used, or comes after something simpler
that the old browser understands, as `100vh` before `100dvh`.

## Consequences

- **The look is the same everywhere.** Light and dark are two lists of colors, and the color of a picked face is a layer
  over its card instead of a `color-mix()`.
- **What is checked:** Stylelint refuses `light-dark()` and `color-mix()`. On every push `npm run e2e:old` opens the
  build in Playwright's image of February 2022, with Chromium 100, Firefox 96 and the engine of Safari 15.4: it makes a
  playlist, and fails on any error of the page and on any style rule the browser does not understand, whatever its name.
  The pictures it takes stay with the run for a week.
- **A function can be missing in a version that has it.** Safari takes from the system how to write a list, such as "A
  and B", and before macOS 11 it finds nothing there. The first run in that image stopped on it: the page checks that
  the function is there, and puts commas between the names.
- **Angular warns about these browsers at every build.** If one of its releases stops working there, this check says so
  before the page is published, and the choice is made again.
- **A browser older than these** may still open the page, without any promise.
