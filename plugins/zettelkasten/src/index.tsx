/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Zettelkasten Plugin for ReaderGo
 * 
 * Provides comprehensive bidirectional note linking via [[Note Title]],
 * real-time autocomplete dropdown, backlinks panel, and forward links panel.
 */

// audit-ignore: sdk-boundary
import React from 'react';
import { Plugin, PluginContext, EditorExtension, SidebarPanel } from '@readergo/plugin-sdk';
import { InternalLinkExtension } from './extensions/InternalLinkExtension';
import { LinkAutocompleteExtension } from './extensions/LinkAutocompleteExtension';
import { BacklinksPanel } from './components/BacklinksPanel';
import { ForwardLinksPanel } from './components/ForwardLinksPanel';
// audit-ignore: sdk-boundary
import { useNotesStore } from '@/lib/store';
// audit-ignore: sdk-boundary
import { extractLinks, extractContext, countLinkOccurrences, stripHtml } from '@/lib/utils/link-parsing';

const manifest = {
    id: 'readergo.features.zettelkasten',
    name: 'Zettelkasten',
    version: '1.0.3',
    description: 'Bidirectional note linking via [[Note Title]], link autocomplete, backlinks, and forward links',
    category: 'feature' as const,
    provides: ['editor-extension', 'sidebar-panel', 'zettelkasten-service'],
    requires: ['document-storage'],
    permissions: ['note:read' as const, 'note:write' as const],
};

function normalizeTitle(value?: string | null): string {
    return (value || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function rewriteInternalLinkTitles(
    html: string,
    noteId: string,
    oldTitle: string,
    newTitle: string,
): string {
    if (!html || typeof document === 'undefined') return html;

    const root = document.createElement('div');
    root.innerHTML = html;
    const displayTitle = newTitle.replace(/\s+/g, ' ').trim();
    let changed = false;

    root.querySelectorAll('span[data-type="internal-link"]').forEach((span) => {
        const id = span.getAttribute('data-note-id');
        const title = span.getAttribute('data-note-title') || '';
        const matchesId = id === noteId;
        const matchesLegacyTitle = !id && normalizeTitle(title) === normalizeTitle(oldTitle);
        if (!matchesId && !matchesLegacyTitle) return;

        span.setAttribute('data-note-id', noteId);
        span.setAttribute('data-note-title', newTitle);
        if (span.getAttribute('data-display-text') === oldTitle) {
            span.setAttribute('data-display-text', displayTitle);
        } else {
            const attrDisplay = span.getAttribute('data-display-text');
            if (attrDisplay && normalizeTitle(attrDisplay) === normalizeTitle(oldTitle)) {
                span.setAttribute('data-display-text', displayTitle);
            }
        }
        const text = span.textContent || '';
        const wiki = text.match(/^\[\[([\s\S]*?)(?:\|([\s\S]*?))?\]\]$/);
        if (wiki) {
            const alias = wiki[2];
            span.textContent = alias !== undefined
                ? `[[${displayTitle}|${alias}]]`
                : `[[${displayTitle}]]`;
        } else if (text === oldTitle) {
            span.textContent = displayTitle;
        }
        changed = true;
    });

    const target = `[[${oldTitle}]]`;
    const replacement = `[[${displayTitle}]]`;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (parent?.closest('span[data-type="internal-link"]')) continue;
        const value = node.nodeValue || '';
        if (value.includes(target)) {
            node.nodeValue = value.split(target).join(replacement);
            changed = true;
        }
    }

    return changed ? root.innerHTML : html;
}

export const ZettelkastenPlugin: Plugin = {
    manifest,

    async activate(context: PluginContext): Promise<void> {
        context.log.info('Zettelkasten plugin activating...');

        // 1. Register TipTap Editor Extension for [[Note Title]] and Autocomplete
        const editorExtension: EditorExtension = {
            id: 'readergo.zettelkasten.editor-extension',
            name: 'Zettelkasten Links & Autocomplete',
            getExtensions: () => [
                InternalLinkExtension as unknown as any,
                LinkAutocompleteExtension as unknown as any,
            ],
            commands: {
                insertInternalLink: (editor: any) => {
                    editor.chain().focus().insertContent('[[]]').setTextSelection(editor.state.selection.from - 2).run();
                },
            },
        };

        context.registerCapability('editor-extension', editorExtension);
        context.log.info('✅ Registered editor-extension capability');

        // 2. Register Backlinks Sidebar Panel
        const backlinksPanel: SidebarPanel = {
            id: 'readergo.zettelkasten.backlinks',
            name: 'Backlinks',
            position: 'right',
            order: 10,
            render: ({ noteId, onNavigateToNote }) => (
                <BacklinksPanel noteId={noteId} onNavigateToNote={onNavigateToNote} />
            ),
        };

        context.registerCapability('sidebar-panel', backlinksPanel);
        context.log.info('✅ Registered backlinks sidebar panel');

        // 3. Register Forward Links Sidebar Panel
        const forwardLinksPanel: SidebarPanel = {
            id: 'readergo.zettelkasten.forward-links',
            name: 'Outgoing Links',
            position: 'right',
            order: 20,
            render: ({ noteId, onNavigateToNote, onCreateNote }) => (
                <ForwardLinksPanel
                    noteId={noteId}
                    onNavigateToNote={onNavigateToNote}
                    onCreateNote={onCreateNote}
                />
            ),
        };

        context.registerCapability('sidebar-panel', forwardLinksPanel);
        context.log.info('✅ Registered forward links sidebar panel');

        // 4. Register Command: open or create note by title
        await context.registerCommand({
            id: 'readergo.zettelkasten.openOrCreate',
            title: 'Open or Create Document by Title',
            handler: async (payload?: { title?: string; noteId?: string }) => {
                const noteId = payload?.noteId?.trim();
                const title = payload?.title?.trim();
                if (!noteId && !title) return { success: false, error: 'Title is required' };

                const allNotes = useNotesStore.getState().notes || [];
                // The stable id wins. Title matching is only for legacy links
                // and for links whose target did not exist when they were typed.
                const target =
                    (noteId ? allNotes.find((n) => n.id === noteId) : undefined) ||
                    (title
                        ? allNotes.find(
                              (n) => n.title && normalizeTitle(n.title) === normalizeTitle(title),
                          )
                        : undefined);

                if (target) {
                    await context.executeCommand('document.open', { id: target.id });
                    return { success: true, documentId: target.id, noteId: target.id, created: false };
                }

                if (!title) {
                    return { success: false, error: `Document with ID "${noteId}" was not found.` };
                }

                // If document does not exist, ask user to create it
                const shouldCreate = typeof window !== 'undefined'
                    ? window.confirm(`Document "${title}" does not exist. Create it now?`)
                    : true;

                if (!shouldCreate) {
                    return { success: false, cancelled: true };
                }

                const createResult = (await context.executeCommand('document.create', {
                    title,
                    content: '',
                    type: 'note',
                    status: 'draft',
                })) as any;

                if (createResult && createResult.success === false) {
                    return { success: false, error: createResult.error };
                }
                const created =
                    createResult && typeof createResult === 'object' && 'data' in createResult
                        ? createResult.data
                        : createResult;
                const newId = created?.id;
                if (!newId) {
                    return { success: false, error: 'Failed to create document' };
                }

                await context.executeCommand('document.open', { id: newId });
                return { success: true, documentId: newId, noteId: newId, created: true };
            },
        });

        // 5. Register Command: get backlinks
        await context.registerCommand({
            id: 'readergo.zettelkasten.getBacklinks',
            title: 'Get Note Backlinks',
            handler: async (payload?: { noteTitle?: string; noteId?: string }) => {
                const allNotes = useNotesStore.getState().notes || [];
                const target =
                    (payload?.noteId ? allNotes.find((n) => n.id === payload.noteId) : undefined) ||
                    (payload?.noteTitle
                        ? allNotes.find(
                              (n) => normalizeTitle(n.title) === normalizeTitle(payload.noteTitle),
                          )
                        : undefined);

                if (!target) return [];

                // Prefer the indexed graph so aliased and id-based links count too.
                const graph = (await context.executeCommand('readergo.graph.backlinks', {
                    title: target.title,
                    targetId: target.id,
                    detailed: true,
                })) as { success?: boolean; data?: any[] } | null;

                if (graph?.success && Array.isArray(graph.data)) {
                    const items = new Map<string, { noteId: string; noteTitle: string; context: string; linkCount: number }>();
                    for (const row of graph.data) {
                        if (!row?.sourceId || row.sourceId === target.id) continue;
                        const existing = items.get(row.sourceId);
                        if (existing) {
                            existing.linkCount += 1;
                        } else {
                            items.set(row.sourceId, {
                                noteId: row.sourceId,
                                noteTitle: row.sourceTitle || 'Untitled',
                                context: row.contextSnippet || '',
                                linkCount: 1,
                            });
                        }
                    }
                    return Array.from(items.values()).sort((a, b) => b.linkCount - a.linkCount);
                }

                // Fallback for providers without the indexed graph.
                return allNotes
                    .filter((n) => n.id !== target.id && n.content)
                    .map((n) => {
                        const plain = stripHtml(n.content || '');
                        const count = countLinkOccurrences(plain, target.title);
                        if (count <= 0) return null;
                        return {
                            noteId: n.id,
                            noteTitle: n.title,
                            context: extractContext(plain, target.title),
                            linkCount: count,
                        };
                    })
                    .filter((item): item is NonNullable<typeof item> => item !== null)
                    .sort((a, b) => b.linkCount - a.linkCount);
            },
        });

        // 6. Register Command: get forward links
        await context.registerCommand({
            id: 'readergo.zettelkasten.getForwardLinks',
            title: 'Get Forward Links',
            handler: async (payload?: { content?: string }) => {
                const content = payload?.content || '';
                if (!content) return [];

                const plain = stripHtml(content);
                const links = extractLinks(plain);
                const allNotes = useNotesStore.getState().notes || [];

                return links.map((link) => {
                    const target = allNotes.find(
                        (n) => normalizeTitle(n.title) === normalizeTitle(link.noteTitle)
                    );
                    return {
                        noteTitle: link.noteTitle,
                        displayText: link.displayText,
                        exists: !!target,
                        noteId: target?.id || null,
                        context: extractContext(plain, link.noteTitle),
                    };
                });
            },
        });

        // 7. Refresh displayed titles for links that point at a renamed note.
        await context.registerCommand({
            id: 'readergo.zettelkasten.refreshLinkTitles',
            title: 'Refresh Internal Link Titles',
            handler: async (payload?: { noteId?: string; oldTitle?: string; newTitle?: string }) => {
                const noteId = payload?.noteId?.trim();
                const oldTitle = payload?.oldTitle?.trim();
                const newTitle = payload?.newTitle?.trim();
                if (!noteId || !oldTitle || !newTitle || oldTitle === newTitle) {
                    return { success: true, updated: 0 };
                }

                const backlinks = (await context.executeCommand('readergo.graph.backlinks', {
                    title: oldTitle,
                    targetId: noteId,
                    detailed: true,
                })) as { success?: boolean; data?: any[] } | null;

                const sourceIds = new Set<string>();
                for (const link of backlinks?.data || []) {
                    if (link?.sourceId && link.sourceId !== noteId) {
                        sourceIds.add(link.sourceId);
                    }
                }

                let updated = 0;
                for (const sourceId of sourceIds) {
                    const res = (await context.executeCommand('readergo.note.get', {
                        id: sourceId,
                    })) as { success?: boolean; data?: any } | null;
                    const doc = res?.data;
                    if (!doc || typeof doc.content !== 'string') continue;

                    const next = rewriteInternalLinkTitles(doc.content, noteId, oldTitle, newTitle);
                    if (next === doc.content) continue;

                    const save = (await context.executeCommand('readergo.document.update', {
                        id: sourceId,
                        content: next,
                        mode: 'replace',
                        expectedVersion: typeof doc.version === 'number' ? doc.version : undefined,
                    })) as { success?: boolean; error?: string } | null;

                    if (save && save.success === false) {
                        context.log.warn(
                            `Could not refresh link titles in ${sourceId}: ${save.error || 'update failed'}`,
                        );
                        continue;
                    }
                    updated++;
                }

                return { success: true, updated };
            },
        });

        // 8. Register Zettelkasten Service capability
        context.registerCapability('zettelkasten-service', {
            extractLinks: (content: string) => extractLinks(stripHtml(content)),
            extractContext: (content: string, title: string) => extractContext(stripHtml(content), title),
            countOccurrences: (content: string, title: string) => countLinkOccurrences(stripHtml(content), title),
        });

        context.log.info('Zettelkasten plugin activated successfully');
    },

    async deactivate(context: PluginContext): Promise<void> {
        context.log.info('Zettelkasten plugin deactivated');
    },
};

export default ZettelkastenPlugin;
