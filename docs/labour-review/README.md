# Settler labour review

Run `npm.cmd run play` from the repository root. With motion enabled, walk to I9, fell the tree, then limb and buck it. Expect a shoulder-height cut followed by lower strokes, two logs and the usual 35 and 90 minute costs. Start walking mid-stroke or enable reduced motion. The tool should disappear immediately. On a supplied building site check the mallet during partial work. In a planted garden check the tilted watering can.

[Close](buck-2.4-1.5.jpg) and [clearing](buck-2.4-10.jpg) show successive frames on headless Chromium at 1440 × 980. Regenerate with CABIN_LABOUR_REVIEW=1 in the environment when running the settler-labour Playwright spec. Nearby falling foliage can obscure the first stroke from the side. Contact aims at the plot working area, so individual pieces and irregular walls can miss the tool. Jobs commit immediately and the animation never delays their results.

The original procedural tools in src/settler-labour.ts build directly into the rig, with no external assets or export step. They use tile units, Y up, +Z forward and a palm pivot. The can reuses the game's vessel. These captures cover daylight timber work only. Seasonal, dusk and supported-hardware performance comparisons remain outstanding.
