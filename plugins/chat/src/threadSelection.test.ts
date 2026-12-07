import { describe, expect, it } from 'vitest';
import { newThreadId, pickDocumentThread } from './threadSelection';

const base = { title: 't', createdAt: 1, messageCount: 0 };

describe('pickDocumentThread', () => {
  it('returns the most recently updated thread for the document', () => {
    const picked = pickDocumentThread(
      [
        { ...base, id: 'a', documentId: 'doc1', updatedAt: 10 },
        { ...base, id: 'b', documentId: 'doc1', updatedAt: 30 },
        { ...base, id: 'c', documentId: 'doc2', updatedAt: 99 },
      ],
      'doc1',
    );
    expect(picked?.id).toBe('b');
  });

  it('returns null when the document has no thread or no document is open', () => {
    const list = [{ ...base, id: 'a', documentId: 'doc1', updatedAt: 10 }];
    expect(pickDocumentThread(list, 'doc9')).toBeNull();
    expect(pickDocumentThread(list, undefined)).toBeNull();
  });
});

describe('newThreadId', () => {
  it('is unique per timestamp and uses the conv_ prefix', () => {
    expect(newThreadId(1000)).toMatch(/^conv_/);
    expect(newThreadId(1000)).not.toBe(newThreadId(2000));
  });
});
