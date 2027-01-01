import { SpreadsheetToolbar } from './editor/SpreadsheetToolbar';
import { PluginContext, EditorProvider, EditorCapability, ExtensionSlotProvider, definePlugin } from '@readergo/plugin-sdk';
import { Table } from 'lucide-react';
import { SpreadsheetDocumentEditor } from './SpreadsheetDocumentEditor';
import { createGrid, DEFAULT_COLS, DEFAULT_ROWS } from './core/SpreadsheetEngine';
import { SpreadsheetSkeleton } from './SpreadsheetSkeleton';
import React from 'react';
import { SpreadsheetPanel } from './SpreadsheetPanel';

export interface SpreadsheetCapability extends EditorCapability {
    addRowAbove(): void;
    addRowBelow(): void;
    deleteRow(): void;
    addColumnLeft(): void;
    addColumnRight(): void;
    deleteColumn(): void;
    clearCell(): void;
    undo?(): void;
    redo?(): void;
    exportCSV(): void;
}

const manifest = {
    id: 'readergo.editor.spreadsheet',
    name: 'Spreadsheet',
    version: '1.2.0',
    description: 'Full-pane grid editor for spreadsheet data',
    category: 'editor' as const,
    provides: ['editor-provider', 'activity-bar-item', 'extension-slot', 'right-pane-panel'],
    permissions: [],
};

const spreadsheetEditorProvider: EditorProvider = {
    id: 'spreadsheet-editor',
    name: 'Spreadsheet',
    componentId: 'spreadsheet',
    supportedTypes: ['spreadsheet', 'grid'],
};

type EditorCap = SpreadsheetCapability | null | undefined;

function withEditor(
    context: PluginContext,
    payload: { editorInstanceId?: string } | undefined,
    run: (editor: SpreadsheetCapability) => void,
): boolean {
    const editor = context.getActiveEditor({
        editorInstanceId: payload?.editorInstanceId,
    }) as EditorCap;
    if (!editor) return false;
    run(editor);
    return true;
}

export default definePlugin({
    manifest: manifest as any,
    async setup(context: PluginContext) {
        context.log.info('Spreadsheet Editor plugin activated');
        context.registerCapability('editor-provider', spreadsheetEditorProvider);

        context.registerDocumentType({
            type: 'spreadsheet',
            label: 'Spreadsheet',
            icon: Table,
            create: () => ({
                content: '',
                data: { grid: createGrid(DEFAULT_ROWS, DEFAULT_COLS) },
            }),
        });

        spreadsheetEditorProvider.supportedTypes?.forEach((type) => {
            context.registerEditor({
                type,
                component: SpreadsheetDocumentEditor,
                capabilityId: spreadsheetEditorProvider.id,
                loadingComponent: SpreadsheetSkeleton,
                layout: 'fill',
            });
        });

        context.registerCapability('activity-bar-item', {
            id: 'spreadsheet-new',
            icon: Table,
            label: 'New Spreadsheet',
            order: 2,
            position: 'top',
            noteType: 'spreadsheet',
        });

        context.registerCommand({
            id: 'readergo.spreadsheet.addRow',
            title: 'Add Row',
            handler: (payload?: { editorInstanceId?: string }) =>
                withEditor(context, payload, (e) => e.addRowBelow()),
        });
        context.registerCommand({
            id: 'readergo.spreadsheet.deleteRow',
            title: 'Delete Row',
            handler: (payload?: { editorInstanceId?: string }) =>
                withEditor(context, payload, (e) => e.deleteRow()),
        });
        context.registerCommand({
            id: 'readergo.spreadsheet.addColumn',
            title: 'Add Column',
            handler: (payload?: { editorInstanceId?: string }) =>
                withEditor(context, payload, (e) => e.addColumnRight()),
        });
        context.registerCommand({
            id: 'readergo.spreadsheet.deleteColumn',
            title: 'Delete Column',
            handler: (payload?: { editorInstanceId?: string }) =>
                withEditor(context, payload, (e) => e.deleteColumn()),
        });
        context.registerCommand({
            id: 'readergo.spreadsheet.clearCell',
            title: 'Clear Cell',
            handler: (payload?: { editorInstanceId?: string }) =>
                withEditor(context, payload, (e) => e.clearCell()),
        });
        context.registerCommand({
            id: 'readergo.spreadsheet.undo',
            title: 'Undo',
            handler: (payload?: { editorInstanceId?: string }) =>
                withEditor(context, payload, (e) => e.undo?.()),
        });
        context.registerCommand({
            id: 'readergo.spreadsheet.redo',
            title: 'Redo',
            handler: (payload?: { editorInstanceId?: string }) =>
                withEditor(context, payload, (e) => e.redo?.()),
        });
        context.registerCommand({
            id: 'readergo.spreadsheet.export',
            title: 'Export CSV',
            handler: (payload?: { editorInstanceId?: string }) =>
                withEditor(context, payload, (e) => e.exportCSV()),
        });

        context.registerCapability<ExtensionSlotProvider>('extension-slot', {
            id: 'spreadsheet-toolbar',
            slotId: 'editor-toolbar',
            component: SpreadsheetToolbar,
            order: 10,
        });

        await context.registerCapability('right-pane-panel', {
            id: 'readergo.editor.spreadsheet.panel',
            title: 'Sheet',
            documentTypes: ['spreadsheet', 'grid'],
            icon: Table,
            order: 28,
            presentation: 'both',
            sizing: 'auto',
            render: (props: Parameters<typeof SpreadsheetPanel>[0]) => (
                <SpreadsheetPanel {...props} />
            ),
        });

        return async () => {
            context.log.info('Spreadsheet Editor plugin deactivated');
        };
    },
});
