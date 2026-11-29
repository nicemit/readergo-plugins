/**
 * Link Autocomplete TipTap Extension
 * 
 * Provides an interactive dropdown popup whenever the user types `[[`.
 * Supports keyboard navigation, mouse click, filtering, and quick note creation.
 * Fully self-contained within the Zettelkasten plugin.
 */

// audit-ignore: sdk-boundary
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
// audit-ignore: sdk-boundary
import { useNotesStore } from '@/lib/store';
// audit-ignore: sdk-boundary
import { executeCommand } from '@/lib/platform/actions';

interface AutocompleteState {
    isOpen: boolean;
    query: string;
    startPos: number;
    selectedIndex: number;
    suggestions: Array<{ id: string; title: string }>;
}

const POPUP_STYLE_ID = 'zettelkasten-autocomplete-styles';

function ensurePopupStyles(): void {
    if (typeof document === 'undefined' || document.getElementById(POPUP_STYLE_ID)) {
        return;
    }
    const style = document.createElement('style');
    style.id = POPUP_STYLE_ID;
    style.textContent = `
[data-zettelkasten-autocomplete="true"] {
    position: fixed;
    z-index: 120;
    overflow: hidden;
    background: hsl(var(--popover));
    color: hsl(var(--popover-foreground));
    border: 1px solid hsl(var(--border));
    border-radius: var(--radius-lg, 0.5rem);
    box-shadow: var(--shadow-lg, 0 10px 15px -3px rgb(0 0 0 / 0.15));
    font-family: inherit;
}
[data-zettelkasten-autocomplete="true"] .zk-header,
[data-zettelkasten-autocomplete="true"] .zk-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
    background: hsl(var(--muted) / 0.55);
    color: hsl(var(--muted-foreground));
}
[data-zettelkasten-autocomplete="true"] .zk-header {
    border-bottom: 1px solid hsl(var(--border));
}
[data-zettelkasten-autocomplete="true"] .zk-footer {
    border-top: 1px solid hsl(var(--border));
    padding: 6px 12px;
    font-size: 11px;
}
[data-zettelkasten-autocomplete="true"] .zk-title {
    color: hsl(var(--foreground));
    font-size: 12px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
[data-zettelkasten-autocomplete="true"] .zk-header-main {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}
[data-zettelkasten-autocomplete="true"] .zk-kicker {
    color: hsl(var(--muted-foreground));
    font-size: 10px;
    font-weight: 500;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    white-space: nowrap;
}
[data-zettelkasten-autocomplete="true"] .zk-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 190px;
    overflow-y: auto;
    padding: 6px;
    scrollbar-width: thin;
    scrollbar-color: hsl(var(--border)) transparent;
}
[data-zettelkasten-autocomplete="true"] .zk-list::-webkit-scrollbar {
    width: 8px;
}
[data-zettelkasten-autocomplete="true"] .zk-list::-webkit-scrollbar-thumb {
    background: hsl(var(--border));
    border-radius: 999px;
}
[data-zettelkasten-autocomplete="true"] .zk-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid transparent;
    border-radius: var(--radius-md, 0.375rem);
    background: transparent;
    color: hsl(var(--foreground));
    font-size: 13px;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}
[data-zettelkasten-autocomplete="true"] .zk-item:hover {
    background: hsl(var(--muted));
    color: hsl(var(--foreground));
}
[data-zettelkasten-autocomplete="true"] .zk-item.is-selected {
    background: hsl(var(--primary));
    border-color: hsl(var(--primary));
    color: hsl(var(--primary-foreground));
    font-weight: 600;
}
[data-zettelkasten-autocomplete="true"] .zk-icon {
    flex: 0 0 auto;
    color: hsl(var(--muted-foreground));
}
[data-zettelkasten-autocomplete="true"] .zk-item.is-selected .zk-icon,
[data-zettelkasten-autocomplete="true"] .zk-check {
    color: hsl(var(--primary-foreground));
}
[data-zettelkasten-autocomplete="true"] .zk-check {
    flex: 0 0 auto;
}
[data-zettelkasten-autocomplete="true"] .zk-label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
[data-zettelkasten-autocomplete="true"] .zk-create {
    color: hsl(var(--primary));
}
[data-zettelkasten-autocomplete="true"] .zk-create.is-selected {
    color: hsl(var(--primary-foreground));
}
[data-zettelkasten-autocomplete="true"] .zk-create strong {
    text-decoration: underline;
}
[data-zettelkasten-autocomplete="true"] .zk-empty {
    padding: 24px 16px;
    color: hsl(var(--muted-foreground));
    font-size: 12px;
    text-align: center;
}
[data-zettelkasten-autocomplete="true"] .zk-kbd {
    font-family: var(--font-mono, ui-monospace, monospace);
}
`;
    document.head.appendChild(style);
}

export const LinkAutocompleteExtension = Extension.create({
    name: 'linkAutocomplete',

    addProseMirrorPlugins() {
        const pluginKey = new PluginKey('linkAutocompletePlugin');
        let viewRef: EditorView | null = null;
        let containerEl: HTMLDivElement | null = null;

        const state: AutocompleteState = {
            isOpen: false,
            query: '',
            startPos: -1,
            selectedIndex: 0,
            suggestions: [],
        };

        const renderPopup = () => {
            if (!containerEl) {
                ensurePopupStyles();
                containerEl = document.createElement('div');
                containerEl.setAttribute('data-zettelkasten-autocomplete', 'true');
                containerEl.style.display = 'none';
                document.body.appendChild(containerEl);
            }
            ensurePopupStyles();

            if (!state.isOpen || !viewRef || viewRef.isDestroyed) {
                containerEl.style.display = 'none';
                return;
            }

            // Calculate position
            const { from } = viewRef.state.selection;
            let coords: { left: number; right: number; top: number; bottom: number };
            try {
                coords = viewRef.coordsAtPos(from);
            } catch {
                containerEl.style.display = 'none';
                return;
            }

            const viewportWidth = window.innerWidth;
            const viewportHeight = window.innerHeight;
            const dropdownWidth = Math.min(320, Math.max(240, viewportWidth - 20));
            const maxHeight = 280;

            containerEl.style.width = `${dropdownWidth}px`;
            containerEl.style.maxHeight = `${maxHeight}px`;

            let top = coords.bottom + 8;
            let left = coords.left;

            if (left + dropdownWidth > viewportWidth - 10) {
                left = viewportWidth - dropdownWidth - 10;
            }
            if (left < 10) {
                left = 10;
            }

            if (coords.bottom + maxHeight > viewportHeight - 10) {
                top = coords.top - maxHeight - 8;
            }
            if (top < 10) {
                top = 10;
            }

            containerEl.style.top = `${top}px`;
            containerEl.style.left = `${left}px`;
            containerEl.style.display = 'block';

            // Render HTML content
            const queryText = state.query.trim();
            const hasExactMatch = state.suggestions.some(
                (n) => n.title.toLowerCase() === queryText.toLowerCase()
            );
            const showCreateOption = queryText.length > 0 && !hasExactMatch;
            const totalItems = state.suggestions.length + (showCreateOption ? 1 : 0);

            if (state.selectedIndex >= totalItems) {
                state.selectedIndex = Math.max(0, totalItems - 1);
            }

            let html = `
                <div class="zk-header">
                    <div class="zk-header-main">
                        <svg class="zk-icon" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                        </svg>
                        <span class="zk-title">
                            ${queryText ? `Link to: "${escapeHtml(queryText)}"` : 'Link to note'}
                        </span>
                    </div>
                    <span class="zk-kicker">Zettelkasten</span>
                </div>
                <div class="zk-list" role="listbox" aria-label="Link suggestions">
            `;

            if (state.suggestions.length === 0 && !showCreateOption) {
                html += `
                    <div class="zk-empty">No notes found</div>
                `;
            } else {
                state.suggestions.forEach((note, idx) => {
                    const isSelected = idx === state.selectedIndex;
                    html += `
                        <button type="button" role="option" aria-selected="${isSelected ? 'true' : 'false'}" data-index="${idx}" class="zk-item zettelkasten-suggestion-item${isSelected ? ' is-selected' : ''}">
                            <svg class="zk-icon" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            <span class="zk-label">${escapeHtml(note.title)}</span>
                            ${isSelected ? `
                                <svg class="zk-check" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                                </svg>
                            ` : ''}
                        </button>
                    `;
                });

                if (showCreateOption) {
                    const createIdx = state.suggestions.length;
                    const isSelected = createIdx === state.selectedIndex;
                    html += `
                        <button type="button" role="option" aria-selected="${isSelected ? 'true' : 'false'}" data-index="${createIdx}" data-create="true" class="zk-item zk-create zettelkasten-suggestion-item${isSelected ? ' is-selected' : ''}">
                            <svg class="zk-icon" width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                            </svg>
                            <span class="zk-label">Create note: <strong>${escapeHtml(queryText)}</strong></span>
                            ${isSelected ? `
                                <svg class="zk-check" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                                </svg>
                            ` : ''}
                        </button>
                    `;
                }
            }

            html += `
                </div>
                <div class="zk-footer">
                    <span class="zk-kbd">↑↓ Navigate</span>
                    <span class="zk-kbd">↵ Select</span>
                    <span class="zk-kbd">Esc Dismiss</span>
                </div>
            `;

            containerEl.innerHTML = html;

            const selectedEl = containerEl.querySelector<HTMLElement>('.zk-item.is-selected');
            selectedEl?.scrollIntoView({ block: 'nearest', inline: 'nearest' });

            // Attach click listeners to buttons
            const items = containerEl.querySelectorAll('.zettelkasten-suggestion-item');
            items.forEach((item) => {
                item.addEventListener('mousedown', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const idx = parseInt(item.getAttribute('data-index') || '0', 10);
                    selectItem(idx);
                });
            });
        };

        const escapeHtml = (text: string): string => {
            return text
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;');
        };

        const selectItem = (index: number) => {
            if (!viewRef || viewRef.isDestroyed || state.startPos < 0) return;

            const queryText = state.query.trim();
            const isCreateOption = index === state.suggestions.length;

            let noteTitleToInsert = '';
            let noteId: string | null = null;

            if (isCreateOption) {
                noteTitleToInsert = queryText;
                // Create in the background. The link is indexed by title until
                // the new note appears, then resolves to its id.
                void executeCommand('document.create', {
                    title: queryText,
                    content: '',
                    type: 'note',
                    status: 'draft',
                });
            } else if (state.suggestions[index]) {
                noteTitleToInsert = state.suggestions[index].title;
                noteId = state.suggestions[index].id;
            }

            if (!noteTitleToInsert) {
                closePopup();
                return;
            }

            const { from } = viewRef.state.selection;
            // Keep the visible link single-line even when the note title has
            // stray whitespace. The mark carries the real title and id.
            const linkLabel = noteTitleToInsert.replace(/\s+/g, ' ').trim();
            const linkText = `[[${linkLabel}]]`;

            const tr = viewRef.state.tr;
            tr.delete(state.startPos, from);
            tr.insertText(linkText, state.startPos);

            const markType = viewRef.state.schema.marks.internalLink;
            if (markType) {
                tr.addMark(
                    state.startPos,
                    state.startPos + linkText.length,
                    markType.create({
                        noteTitle: noteTitleToInsert,
                        displayText: linkLabel,
                        noteId,
                    }),
                );
            }

            const newPos = state.startPos + linkText.length;
            tr.setSelection(TextSelection.create(tr.doc, newPos));

            viewRef.dispatch(tr);
            viewRef.focus();

            closePopup();
        };

        const closePopup = () => {
            state.isOpen = false;
            state.query = '';
            state.startPos = -1;
            state.selectedIndex = 0;
            state.suggestions = [];
            if (containerEl) {
                containerEl.style.display = 'none';
            }
        };

        const updateSuggestions = () => {
            const allNotes = useNotesStore.getState().notes || [];
            const queryLower = state.query.toLowerCase().trim();

            if (!queryLower) {
                state.suggestions = allNotes.slice(0, 8).map((n) => ({ id: n.id, title: n.title }));
            } else {
                state.suggestions = allNotes
                    .filter((n) => n.title && n.title.toLowerCase().includes(queryLower))
                    .slice(0, 8)
                    .map((n) => ({ id: n.id, title: n.title }));
            }
        };

        return [
            new Plugin({
                key: pluginKey,
                view: (editorView) => {
                    viewRef = editorView;
                    return {
                        update: (view) => {
                            viewRef = view;
                            const { selection, doc } = view.state;
                            const { from, to, empty } = selection;

                            if (!empty || from !== to) {
                                if (state.isOpen) closePopup();
                                return;
                            }

                            // Look backwards from current position for `[[`
                            const textBefore = doc.textBetween(Math.max(0, from - 80), from);
                            const match = textBefore.match(/\[\[([^\]\n]*)$/);

                            if (match) {
                                state.isOpen = true;
                                state.query = match[1] || '';
                                state.startPos = from - match[0].length;
                                updateSuggestions();
                                renderPopup();
                            } else {
                                if (state.isOpen) closePopup();
                            }
                        },
                        destroy: () => {
                            if (containerEl && containerEl.parentNode) {
                                containerEl.parentNode.removeChild(containerEl);
                                containerEl = null;
                            }
                            viewRef = null;
                        },
                    };
                },
                props: {
                    handleKeyDown: (view, event) => {
                        if (!state.isOpen) return false;

                        const queryText = state.query.trim();
                        const hasExactMatch = state.suggestions.some(
                            (n) => n.title.toLowerCase() === queryText.toLowerCase()
                        );
                        const showCreateOption = queryText.length > 0 && !hasExactMatch;
                        const totalItems = state.suggestions.length + (showCreateOption ? 1 : 0);

                        if (event.key === 'ArrowDown') {
                            if (totalItems > 0) {
                                event.preventDefault();
                                event.stopPropagation();
                                state.selectedIndex = (state.selectedIndex + 1) % totalItems;
                                renderPopup();
                                return true;
                            }
                        }

                        if (event.key === 'ArrowUp') {
                            if (totalItems > 0) {
                                event.preventDefault();
                                event.stopPropagation();
                                state.selectedIndex = (state.selectedIndex - 1 + totalItems) % totalItems;
                                renderPopup();
                                return true;
                            }
                        }

                        if (event.key === 'Enter' || event.key === 'Tab') {
                            if (totalItems > 0) {
                                event.preventDefault();
                                event.stopPropagation();
                                selectItem(state.selectedIndex);
                                return true;
                            }
                        }

                        if (event.key === 'Escape') {
                            event.preventDefault();
                            event.stopPropagation();
                            closePopup();
                            return true;
                        }

                        return false;
                    },
                },
            }),
        ];
    },
});
