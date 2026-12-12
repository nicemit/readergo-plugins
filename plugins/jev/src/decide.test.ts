import { describe, expect, it } from 'vitest';
import {
  choiceRequest,
  normalizeDecideRequest,
  normalizeModelId,
  noulRequest,
  scoreRequest,
  validateQuestion,
} from './decide';

describe('normalizeDecideRequest', () => {
  it('accepts a mixed question map', () => {
    const req = normalizeDecideRequest({
      state: { ticket: 'Charged twice' },
      questions: {
        route: {
          type: 'choice',
          instructions: 'Where should this go?',
          criteria: { billing: 'money', bug: 'broken' },
        },
        urgency: {
          type: 'score',
          instructions: 'How urgent?',
          criteria: ['low', 'high'],
        },
        escalate: {
          type: 'noul',
          instructions: 'Escalate now?',
        },
      },
    });
    expect(Object.keys(req.questions)).toEqual(['route', 'urgency', 'escalate']);
    expect(req.questions.route.type).toBe('choice');
  });

  it('rejects empty state and bad question ids', () => {
    expect(() =>
      normalizeDecideRequest({
        state: '  ',
        questions: {
          route: {
            type: 'noul',
            instructions: 'ok?',
          },
        },
      }),
    ).toThrow(/state/i);

    expect(() =>
      normalizeDecideRequest({
        state: 'x',
        questions: {
          'bad-id': {
            type: 'noul',
            instructions: 'ok?',
          },
        },
      }),
    ).toThrow(/Question id/);
  });
});

describe('validateQuestion', () => {
  it('requires two choice options', () => {
    expect(() =>
      validateQuestion('route', {
        type: 'choice',
        instructions: 'Where?',
        criteria: { only: 'one' },
      }),
    ).toThrow(/at least 2/);
  });
});

describe('normalizeModelId', () => {
  it('keeps OpenRouter slugs and expands bare jev-* ids', () => {
    expect(normalizeModelId('~typesafe/jev-latest')).toBe('~typesafe/jev-latest');
    expect(normalizeModelId('typesafe/jev-1.14')).toBe('typesafe/jev-1.14');
    expect(normalizeModelId('jev-latest')).toBe('~typesafe/jev-latest');
  });
});

describe('convenience builders', () => {
  it('builds single-question requests under answer', () => {
    expect(
      choiceRequest({
        state: 'hi',
        instructions: 'pick',
        options: { a: 'A', b: 'B' },
      }).questions.answer.type,
    ).toBe('choice');

    expect(
      scoreRequest({
        state: 'hi',
        instructions: 'rate',
        levels: ['low', 'high'],
      }).questions.answer.type,
    ).toBe('score');

    expect(
      noulRequest({
        state: 'hi',
        instructions: 'yes?',
      }).questions.answer.type,
    ).toBe('noul');
  });
});
