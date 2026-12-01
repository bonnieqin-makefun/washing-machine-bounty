// The funniest thing my washing machine would say.
//
// A make.fun bounty entry: one short line, in my washing machine's voice.
// Run with: node main.ts
const line = 'I ate one sock. Just one. Every single time. And I will absolutely do it again.';
console.log(line);

// The judge compares entries by the file this program writes to /output/entry.txt
// (outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
try {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.txt"), line + "\n");
} catch {
  try { writeFileSync("entry.txt", line + "\n"); } catch { /* the line was already printed above */ }
}
