import fs from 'node:fs';
import path from 'node:path';
import { LevelLoader } from '../src/gameplay/LevelLoader';
import { StabilityValidator } from '../src/core/StabilityValidator';

const levelsPath = path.resolve(process.cwd(), 'src/levels/levels.json');
const raw = JSON.parse(fs.readFileSync(levelsPath, 'utf-8'));
const levels = LevelLoader.parseLevels(raw);

console.log(`\n🔍 Slice Craft StabilityValidator — Checking ${levels.length} levels (180 ticks each)...\n`);

const results = StabilityValidator.validateAll(levels);
let failed = 0;

for (const res of results) {
  const icon = res.passed ? '✅' : '❌';
  console.log(
    `${icon} Lv.${String(res.levelId).padStart(2, '0')} [${res.levelName}] ` +
      `maxSpd=${res.maxInitialSpeed} maxDisp=${res.maxDisplacement}px ` +
      `earlyShred=${res.earlyShredCount} overlaps=${res.overlapPairs} (${res.durationMs}ms)`
  );
  if (!res.passed) {
    failed++;
    for (const v of res.ironLawViolations) {
      console.log(`    ↳ ${v}`);
    }
  }
}

const conflicts = StabilityValidator.validateCampaignDiversity(levels, 3, 0.72);
console.log(
  `\n🎨 Silhouette Anti-Repetition Gate (rolling 3-level window, max 72%): ` +
    `${conflicts.length === 0 ? '✅ 0 conflicts' : `❌ ${conflicts.length} similar pairs`}`
);
for (const c of conflicts.slice(0, 15)) {
  console.log(`    ↳ Lv.${c.levelA} ↔ Lv.${c.levelB}: similarity ${(c.similarity * 100).toFixed(1)}%`);
}

console.log(`\nSummary: ${results.length - failed}/${results.length} physics passed, ${conflicts.length} silhouette conflicts.`);
if (failed > 0 || conflicts.length > 0) {
  process.exit(1);
}
