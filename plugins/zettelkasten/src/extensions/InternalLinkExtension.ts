/**
 * Internal Link TipTap Mark Extension
 * 
 * Provides [[Note Title]] and [[Note Title|Display Alias]] syntax for internal note linking.
 * Part of the Zettelkasten plugin.
 */

// audit-ignore: sdk-boundary
import { Mark, mergeAttributes, markInputRule, markPasteRule } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
// audit-ignore: sdk-boundary
import { executeCommand } from '@/lib/platform/actions';
// audit-ignore: sdk-boundary
import { useNotesStore } from '@/lib/store';

export interface InternalLinkOptions {
    HTMLAttributes: Record<string, unknown>;
}

declare module '@tiptap/core' {
    interface Commands<ReturnType> {
        internalLink: {
            /**
             * Set an internal link mark
             */
            setInternalLink: (attributes: { noteTitle: string; displayText?: string }) => ReturnType;
            /**
             * Toggle an internal link mark
             */
            toggleInternalLink: (attributes: { noteTitle: string; displayText?: string }) => ReturnType;
            /**
             * Unset an internal link mark
             */
            unsetInternalLink: () => ReturnType;
        };
    }
}

/**
 * Link pattern: [[Note Title]] or [[Note Title|Display Alias]]
 */
export const LINK_RE = /\[\[([^\]|][^\]]*?)(?:\|([^\]]*?))?\]\]/g;

function normalizeTitle(value?: string | null): string {
    return (value || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export const InternalLinkExtension = Mark.create<InternalLinkOptions>({
    name: 'internalLink',

    addOptions() {
        return {
            HTMLAttributes: {},
        };
    },

    addAttributes() {
        return {
            noteTitle: {
                default: null,
                parseHTML: (element) => element.getAttribute('data-note-title'),
                renderHTML: (attributes) => {
                    if (!attributes.noteTitle) return {};
                    return { 'data-note-title': attributes.noteTitle };
                },
            },
            noteId: {
                default: null,
                parseHTML: (element) => element.getAttribute('data-note-id'),
                renderHTML: (attributes) => {
                    if (!attributes.noteId) return {};
                    return { 'data-note-id': attributes.noteId };
                },
            },
            displayText: {
                default: null,
                parseHTML: (element) => element.getAttribute('data-display-text'),
                renderHTML: (attributes) => {
                    if (!attributes.displayText) return {};
                    return { 'data-display-text': attributes.displayText };
                },
            },
        };
    },

    parseHTML() {
        return [
            {
                tag: 'span[data-type="internal-link"]',
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return [
            'span',
            mergeAttributes(
                this.options.HTMLAttributes,
                {
                    'data-type': 'internal-link',
                    class: 'internal-link cursor-pointer text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-medium underline decoration-blue-400/70 decoration-1 underline-offset-2 hover:decoration-2 transition-all',
                },
                HTMLAttributes
            ),
            0,
        ];
    },

    addCommands() {
        return {
            setInternalLink:
                (attributes) =>
                ({ commands }) => {
                    return commands.setMark(this.name, attributes);
                },
            toggleInternalLink:
                (attributes) =>
                ({ commands }) => {
                    return commands.toggleMark(this.name, attributes);
                },
            unsetInternalLink:
                () =>
                ({ commands }) => {
                    return commands.unsetMark(this.name);
                },
        };
    },

    addInputRules() {
        return [
            markInputRule({
                find: /\[\[([^\]|][^\]]*?)(?:\|([^\]]*?))?\]\]$/,
                type: this.type,
                getAttributes: (match) => {
                    const noteTitle = match[1].trim();
                    const displayText = match[2] !== undefined ? match[2].trim() : noteTitle;
                    const target = useNotesStore
                        .getState()
                        .notes.find((note) => normalizeTitle(note.title) === normalizeTitle(noteTitle));
                    return { noteTitle, displayText, noteId: target?.id || null };
                },
            }),
        ];
    },

    addPasteRules() {
        return [
            markPasteRule({
                find: LINK_RE,
                type: this.type,
                getAttributes: (match) => {
                    const noteTitle = match[1].trim();
                    const displayText = match[2] !== undefined ? match[2].trim() : noteTitle;
                    const target = useNotesStore
                        .getState()
                        .notes.find((note) => normalizeTitle(note.title) === normalizeTitle(noteTitle));
                    return { noteTitle, displayText, noteId: target?.id || null };
                },
            }),
        ];
    },

    addProseMirrorPlugins() {
        return [
            new Plugin({
                key: new PluginKey('internalLinkClickHandler'),
                props: {
                    handleClick: (view, pos, event) => {
                        const { state } = view;
                        const $pos = state.doc.resolve(pos);

                        // Find the internalLink mark at current position
                        const internalLinkMark = state.doc.rangeHasMark(pos, pos + 1, this.type)
                            ? $pos.marks().find((m) => m.type.name === this.name)
                            : null;

                        let noteTitle = internalLinkMark?.attrs?.noteTitle;
                        let noteId = internalLinkMark?.attrs?.noteId;

                        if (!noteTitle || !noteId) {
                            const target = event.target as HTMLElement | null;
                            const linkElement = target?.closest('span[data-type="internal-link"]');
                            if (linkElement) {
                                noteTitle = noteTitle || linkElement.getAttribute('data-note-title');
                                noteId = noteId || linkElement.getAttribute('data-note-id');
                            }
                        }

                        if (noteTitle || noteId) {
                            event.preventDefault();
                            event.stopPropagation();

                            // Prefer the stable id; title is only the display snapshot.
                            void executeCommand('readergo.zettelkasten.openOrCreate', {
                                noteId: noteId || undefined,
                                title: noteTitle || undefined,
                            });
                            return true;
                        }

                        return false;
                    },
                },
            }),
            new Plugin({
                key: new PluginKey('internalLinkParser'),
                appendTransaction: (transactions, oldState, newState) => {
                    if (!transactions.some((tr) => tr.docChanged)) {
                        return null;
                    }

                    const tr = newState.tr;
                    let modified = false;
                    const markType = newState.schema.marks[this.name];

                    if (!markType) return null;

                    const notes = useNotesStore.getState().notes || [];
                    const docSize = newState.doc.content.size;

                    newState.doc.descendants((node, pos) => {
                        if (node.isText) {
                            const text = node.text || '';
                            let match;
                            const re = new RegExp(LINK_RE.source, 'g');

                            while ((match = re.exec(text)) !== null) {
                                const noteTitle = match[1].trim();
                                const displayText = match[2] !== undefined ? match[2].trim() : noteTitle;
                                const from = pos + match.index;
                                const to = from + match[0].length;

                                if (from >= 0 && to <= docSize) {
                                    const $from = newState.doc.resolve(from);
                                    const existingMark = $from.marks().find((mark) => mark.type === markType);
                                    const existingId = existingMark?.attrs?.noteId as string | null | undefined;
                                    const byId = existingId
                                        ? notes.find((note) => note.id === existingId)
                                        : undefined;
                                    const byTitle = notes.find(
                                        (note) =>
                                            note.title &&
                                            normalizeTitle(note.title) === normalizeTitle(noteTitle),
                                    );
                                    const target = byId || byTitle;
                                    const resolvedId = target?.id || existingId || null;
                                    const resolvedTitle = target?.title || noteTitle;
                                    const resolvedDisplay =
                                        match[2] !== undefined
                                            ? displayText
                                            : (existingMark?.attrs?.displayText as string | undefined) || displayText;
                                    const needsUpdate =
                                        !existingMark ||
                                        existingMark.attrs.noteId !== resolvedId ||
                                        existingMark.attrs.noteTitle !== resolvedTitle ||
                                        existingMark.attrs.displayText !== resolvedDisplay;

                                    if (needsUpdate) {
                                        tr.addMark(
                                            from,
                                            to,
                                            markType.create({
                                                noteTitle: resolvedTitle,
                                                displayText: resolvedDisplay,
                                                noteId: resolvedId,
                                            }),
                                        );
                                        modified = true;
                                    }
                                }
                            }
                        }
                    });

                    return modified ? tr : null;
                },
            }),
        ];
    },
});
