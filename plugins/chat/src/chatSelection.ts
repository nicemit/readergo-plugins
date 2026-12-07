/**
 * Keep chat text selection from being stolen by a focused contenteditable
 * (TipTap / ProseMirror restores its caret on document selectionchange).
 */
export function releaseForeignEditables(root?: EventTarget | null): void {
  if (typeof document === 'undefined') return;
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return;
  if (root instanceof Element && root.contains(active)) return;
  if (active.closest('[data-agent-chat-root]')) return;

  const isEditable =
    active.isContentEditable ||
    !!active.closest('.ProseMirror, [contenteditable="true"]');
  if (!isEditable) return;
  active.blur();
}

export function selectionIsInside(root: Element | null): boolean {
  if (!root || typeof window === 'undefined') return false;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return false;
  }
  const node = selection.anchorNode;
  return !!node && root.contains(node);
}
