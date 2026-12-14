import { describe, expect, it } from 'vitest';
import { formatDecideForTool } from './format';
import type { JevDecideResult } from './contract';

describe('formatDecideForTool', () => {
  it('renders readable lines for mixed answers', () => {
    const result: JevDecideResult = {
      ok: true,
      agent: 'runtime:readergo.feature.jev:jev',
      providerId: 'openrouter',
      request: { providerId: 'openrouter', state: 'x', questions: {} },
      response: {
        model: '~typesafe/jev-latest',
        answers: {
          route: {
            type: 'choice',
            choice: 'billing',
            confidence: 0.9,
            probabilities: { billing: 0.9, bug: 0.1 },
          },
          urgency: { type: 'score', score: 2.5, confidence: 0.8 },
          escalate: { type: 'noul', noul: 0.2 },
        },
      },
      decidedAt: '2026-12-10T00:00:00.000Z',
    };
    const text = formatDecideForTool(result);
    expect(text).toContain('provider: openrouter');
    expect(text).toContain('model: ~typesafe/jev-latest');
    expect(text).toContain('route: choice=billing');
    expect(text).toContain('urgency: score=2.5');
    expect(text).toContain('escalate: noul=0.2');
    expect(text).not.toContain('[object Object]');
  });
});
