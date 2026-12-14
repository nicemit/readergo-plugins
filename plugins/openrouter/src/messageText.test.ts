import { describe, expect, it } from 'vitest';
import {
  extractOpenRouterMessageText,
  extractOpenRouterReasoningContent,
} from './messageText';

describe('extractOpenRouterMessageText', () => {
  it('returns plain string content', () => {
    expect(
      extractOpenRouterMessageText({ content: 'Hello there' }),
    ).toBe('Hello there');
  });

  it('joins text parts when content is an array', () => {
    expect(
      extractOpenRouterMessageText({
        content: [
          { type: 'text', text: 'Part A' },
          { type: 'text', text: ' Part B' },
        ],
      }),
    ).toBe('Part A Part B');
  });

  it('falls back to reasoning_content when content is empty', () => {
    expect(
      extractOpenRouterMessageText({
        content: '',
        reasoning_content: 'Thinking out loud: hi!',
      }),
    ).toBe('Thinking out loud: hi!');
  });

  it('falls back to reasoning when content is null', () => {
    expect(
      extractOpenRouterMessageText({
        content: null,
        reasoning: 'Visible answer from reasoning field',
      }),
    ).toBe('Visible answer from reasoning field');
  });

  it('does not use reasoning when tool_calls are present', () => {
    expect(
      extractOpenRouterMessageText({
        content: '',
        reasoning_content: 'internal',
        tool_calls: [{ id: '1' }],
      }),
    ).toBe('');
  });
});

describe('extractOpenRouterReasoningContent', () => {
  it('prefers reasoning_content', () => {
    expect(
      extractOpenRouterReasoningContent({
        reasoning_content: 'keep me',
        reasoning: 'ignore',
      }),
    ).toBe('keep me');
  });

  it('returns undefined when empty', () => {
    expect(extractOpenRouterReasoningContent({ content: 'hi' })).toBeUndefined();
  });
});
