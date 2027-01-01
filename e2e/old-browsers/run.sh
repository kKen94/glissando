#!/bin/sh
# Runs check.mjs in Playwright's image of February 2022: Chromium 100, Firefox 96 and the engine of Safari 15.4. The
# packages are those of that day too, so no run gets others. Usage: `npm run e2e:old`, after `npm run build`.
set -eu
docker run --rm --ipc=host --volume "$PWD:/page" \
  mcr.microsoft.com/playwright:v1.19.2-focal@sha256:3d36197320f4f77b062a7973e99406d10a436e11706eddebde6be08836bfe5d1 \
  sh -c 'cd /tmp &&
    npm install --loglevel=error --no-audit --no-fund --ignore-scripts --before=2022-02-25 playwright-core@1.19.2 &&
    node /page/e2e/old-browsers/check.mjs /tmp/node_modules/playwright-core'
