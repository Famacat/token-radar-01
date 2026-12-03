# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Famacat/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Famacat/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token launch radar: 200 pre-token protocols ranked by implied value under the radar-2 model (TVL × seven-day growth × time with no token), each with a 7-step farm plan that names its cost and time. The board covers all 40 protocols on the snapshot's watchlist plus 160 early pre-token protocols below the $50M floor; 24 live-token protocols are set aside with their market caps shown. Snapshot 2026-11-14, DefiLlama protocol index. Implied value is a model, not a promise.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22.18+ (tested on Node 24). No install: the program uses the standard library only, plus a headless browser (Chrome/Chromium) for the three screenshots in `screenshots/`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=c0gfm419&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
