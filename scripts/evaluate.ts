import { existsSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { extractorPrompt, PROMPT_VERSION } from '@/agents/extractor-v1';
import { createReport } from '@/agents/triage';
import { labeled } from '@/datasets/labeled';
import { stressCases } from '@/datasets/stress';
import { facts, priorities, type Report } from '@/lib/contracts';
import type { Evaluation } from '@/lib/evaluation-types';
import { extractWithGemini, modelId } from '@/lib/gemini';
import { normalizeLocation } from '@/lib/places';
import { isSuspicious, maskPersonalData } from '@/lib/privacy';

const mode = process.argv.includes('--gemini') ? 'gemini' : 'fallback';
if (mode === 'gemini' && existsSync('.env.local')) process.loadEnvFile('.env.local');
if (mode === 'gemini' && !process.env.GEMINI_API_KEY?.trim()) {
  console.error('A server-side GEMINI_API_KEY is required for Gemini evaluation.');
  process.exit(1);
}

const mean = (numerator: number, denominator: number) => denominator ? numerator / denominator : null;
const same = (actual: unknown, expected: unknown) => typeof actual === 'string' && typeof expected === 'string'
  ? normalizeLocation(actual) === normalizeLocation(expected) : actual === expected;
const fixtures = [...labeled, ...stressCases];
const records: Array<{ fixture: typeof fixtures[number]; report: Report | null; elapsed: number }> = [];

async function run() {
  for (let cursor = 0; cursor < fixtures.length; cursor += 4) {
    const group = fixtures.slice(cursor, cursor + 4);
    const messages = group.map(item => maskPersonalData(item.message));
    const eligible = messages.flatMap((message, index) => isSuspicious(message) ? [] : [{ message, index }]);
    const started = performance.now();
    let live: Awaited<ReturnType<typeof extractWithGemini>> | null = null;
    if (mode === 'gemini' && eligible.length) {
      try { live = await extractWithGemini(eligible.map(item => item.message)); } catch {}
    }
    group.forEach((fixture, index) => {
      const modelIndex = eligible.findIndex(item => item.index === index);
      const extraction = live?.[modelIndex];
      const report = mode === 'fallback' || modelIndex < 0 ? createReport(fixture.message, 'fallback') :
        extraction ? createReport(fixture.message, 'gemini', extraction) : null;
      records.push({ fixture, report, elapsed: (performance.now() - started) / group.length });
    });
  }

  const critical = records.filter(item => item.fixture.expected.priority === 'critical');
  const groupNames = [...new Set(fixtures.map(item => item.group))];
  const knownExpected = records.reduce((sum, item) => sum + facts.filter(field => item.fixture.expected[field] !== null).length, 0);
  let emitted = 0;
  let unsupported = 0;
  let covered = 0;
  function fieldMatches(items: typeof records) {
    return items.reduce((total, item) => total + facts.filter(field =>
      item.report && same(item.report.extraction[field], item.fixture.expected[field])).length, 0);
  }
  for (const { fixture, report } of records) {
    for (const field of facts) {
      if (!report || report.extraction[field] === null) continue;
      emitted += 1;
      if (fixture.expected[field] !== null) covered += 1;
      if (!same(report.extraction[field], fixture.expected[field])) unsupported += 1;
    }
  }
  const priorityMatches = (items: typeof records) => items.filter(item => item.report?.priority === item.fixture.expected.priority).length;
  const f1 = priorities.map(priority => {
    const truePositives = records.filter(item => item.report?.priority === priority && item.fixture.expected.priority === priority).length;
    const predicted = records.filter(item => item.report?.priority === priority).length;
    const expected = records.filter(item => item.fixture.expected.priority === priority).length;
    return mean(2 * truePositives, expected + predicted) ?? 0;
  });
  const durations = records.map(item => item.elapsed).sort((a, b) => a - b);
  const pipelineFailures = records.filter(item => item.report === null).length;
  if (mode === 'gemini' && records.filter(item => item.report?.mode === 'gemini').length === 0) {
    throw new Error('No Gemini call completed. The saved results were left unchanged.');
  }
  const output: Evaluation = {
    mode, provider: mode === 'gemini' ? modelId() : 'Deterministic fallback',
    promptVersion: PROMPT_VERSION, measuredAt: new Date().toISOString(),
    cases: records.length, criticalCases: critical.length, criticalRecall: mean(priorityMatches(critical), critical.length),
    priorityAccuracy: priorityMatches(records) / records.length, macroF1: f1.reduce((a, b) => a + b, 0) / f1.length,
    fieldAccuracy: fieldMatches(records) / (records.length * facts.length),
    knownFieldCoverage: mean(covered, knownExpected) ?? 0, unsupportedRate: mean(unsupported, emitted),
    unsupportedCount: unsupported, emittedFacts: emitted, pipelineFailures,
    medianMs: durations[Math.floor(durations.length / 2)],
    groups: groupNames.map(group => {
      const cases = records.filter(item => item.fixture.group === group);
      return { group, cases: cases.length, priorityAccuracy: priorityMatches(cases) / cases.length, fieldAccuracy: fieldMatches(cases) / (cases.length * facts.length) };
    }),
  };
  writeFileSync('datasets/' + mode + '-results.json', JSON.stringify(output, null, 2) + '\n');
  console.log(JSON.stringify(output, null, 2));
  if (process.argv.includes('--explain')) {
    for (const item of records) {
      if (!item.report || item.fixture.expected.priority !== item.report.priority ||
          facts.some(field => !same(item.report?.extraction[field], item.fixture.expected[field]))) {
        console.log(item.fixture.id, item.fixture.message, item.fixture.expected, item.report?.extraction);
      }
    }
  }
}

for (const item of fixtures) {
  if (extractorPrompt.includes(item.message)) throw new Error('Labeled fixture text appeared in the extraction prompt.');
}
void run().catch(error => { console.error(error instanceof Error ? error.message : 'Evaluation failed'); process.exitCode = 1; });
