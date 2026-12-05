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

console.log(`\nSummary: ${results.length - failed}/${results.length} passed.`);
if (failed > 0) {
  process.exit(1);
}
