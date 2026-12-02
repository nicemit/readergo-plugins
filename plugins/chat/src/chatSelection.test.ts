/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest';
import { releaseForeignEditables, selectionIsInside } from './chatSelection';

describe('releaseForeignEditables', () => {
  it('blurs a focused contenteditable outside the chat root', () => {
    const editable = document.createElement('div');
    editable.className = 'ProseMirror';
    editable.contentEditable = 'true';
    const blur = vi.fn();
    editable.blur = blur;
    vi.spyOn(document, 'activeElement', 'get').mockReturnValue(editable);

    releaseForeignEditables(document.createElement('div'));

    expect(blur).toHaveBeenCalled();
  });

  it('does not blur controls inside the chat root', () => {
    const root = document.createElement('div');
    root.setAttribute('data-agent-chat-root', '');
    const input = document.createElement('textarea');
    root.appendChild(input);
    document.body.appendChild(root);
    input.focus();
    const blur = vi.spyOn(input, 'blur');

    releaseForeignEditables(root);

    expect(blur).not.toHaveBeenCalled();
    document.body.removeChild(root);
  });
});

describe('selectionIsInside', () => {
  it('returns false when there is no selection', () => {
    expect(selectionIsInside(document.createElement('div'))).toBe(false);
  });
});
