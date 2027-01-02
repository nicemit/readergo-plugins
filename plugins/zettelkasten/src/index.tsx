/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Zettelkasten Plugin for ReaderGo
 * 
 * Provides comprehensive bidirectional note linking via [[Note Title]],
 * real-time autocomplete dropdown, backlinks panel, and forward links panel.
 */

// audit-ignore: sdk-boundary
import React from 'react';
import { Plugin, PluginContext, EditorExtension, RightPanePanel } from '@readergo/plugin-sdk';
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
    version: '1.2.0',
    description: 'Bidirectional note linking via [[Note Title]], link autocomplete, backlinks, and forward links',
    category: 'feature' as const,
    provides: ['editor-extension', 'right-pane-panel', 'zettelkasten-service'],
    requires: ['document-storage'],
    permissions: ['note:read' as const, 'note:write' as const],
};

function normalizeTitle(value?: string | null): string {
    return (value || '').replace(/\s+/g, ' ').trim().toLowerCase();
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
        const backlinksPanel: RightPanePanel = {
            id: 'readergo.zettelkasten.backlinks',
            title: 'Backlinks',
            order: 10,
            presentation: 'both',
            sizing: 'auto',
            documentTypes: ['note'],
            render: ({ noteId, onNavigateToNote }) => (
                <BacklinksPanel noteId={noteId} onNavigateToNote={onNavigateToNote} />
            ),
        };

        context.registerCapability('right-pane-panel', backlinksPanel);
        context.log.info('✅ Registered backlinks sidebar panel');

        // 3. Register Forward Links Sidebar Panel
        const forwardLinksPanel: RightPanePanel = {
            id: 'readergo.zettelkasten.forward-links',
            title: 'Outgoing Links',
            order: 20,
            presentation: 'both',
            sizing: 'auto',
            documentTypes: ['note'],
            render: ({ noteId, onNavigateToNote, onCreateNote }) => (
                <ForwardLinksPanel
                    noteId={noteId}
                    onNavigateToNote={onNavigateToNote}
                    onCreateNote={onCreateNote}
                />
            ),
        };

        context.registerCapability('right-pane-panel', forwardLinksPanel);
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

                return [];
            },
        });

        // 6. Register Command: get forward links
        await context.registerCommand({
            id: 'readergo.zettelkasten.getForwardLinks',
            title: 'Get Forward Links',
            handler: async (payload?: { noteId?: string; content?: string }) => {
                const allNotes = useNotesStore.getState().notes || [];

                if (payload?.noteId) {
                    const graph = (await context.executeCommand('readergo.graph.outgoing', {
                        sourceId: payload.noteId,
                    })) as { success?: boolean; data?: any[] } | null;

                    return (graph?.data || []).map((link) => {
                        const target =
                            (link?.targetId
                                ? allNotes.find((n) => n.id === link.targetId)
                                : undefined) ||
                            allNotes.find(
                                (n) => normalizeTitle(n.title) === normalizeTitle(link?.targetTitle),
                            );
                        return {
                            noteTitle: target?.title || link?.targetTitle || 'Untitled',
                            displayText:
                                link?.metadata?.displayText || target?.title || link?.targetTitle || 'Untitled',
                            exists: !!target || !!link?.targetId,
                            noteId: target?.id || link?.targetId || null,
                            context: link?.contextSnippet || '',
                        };
                    });
                }

                // No graph command available: keep the local parse for callers
                // that pass raw content only.
                const content = payload?.content || '';
                if (!content) return [];

                const plain = stripHtml(content);
                const links = extractLinks(plain);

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

        // 7. Register Zettelkasten Service capability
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
