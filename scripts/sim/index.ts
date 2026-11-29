/* eslint-disable no-console */
import * as fs from 'fs';
import * as path from 'path';
import type { Sim } from './lib';

async function main() {
  const filters = process.argv.slice(2).map((f) => f.toLowerCase());
  const files = fs
    .readdirSync(__dirname)
    .filter((f) => f.endsWith('.sim.js'))
    .sort();

  let failed = 0;
  let ran = 0;
  for (const file of files) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require(path.join(__dirname, file)) as { default: Sim[] };
    for (const sim of mod.default) {
      const label = `${file.replace('.sim.js', '')} / ${sim.name}`;
      if (filters.length && !filters.some((f) => label.toLowerCase().includes(f))) continue;
      ran++;
      const t0 = Date.now();
      try {
        const res = await sim.run();
        const ok = res.failures.length === 0;
        if (!ok) failed++;
        console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}  (${Date.now() - t0}ms)`);
        for (const l of res.lines) console.log(`      ${l}`);
        for (const f of res.failures.slice(0, 10)) console.log(`   !! ${f}`);
        if (res.failures.length > 10) console.log(`   !! ...and ${res.failures.length - 10} more`);
      } catch (e) {
        failed++;
        console.log(`FAIL  ${label}  crashed: ${(e as Error)?.stack ?? e}`);
      }
    }
  }
  console.log(`\n${ran - failed}/${ran} simulations passed`);
  process.exitCode = failed > 0 ? 1 : 0;
}

main();
