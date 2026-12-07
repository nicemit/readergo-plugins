'use client';

import { EditorProps } from '@readergo/plugin-sdk';
// audit-ignore: sdk-boundary - toolbar slot uses host command bus (same as note toolbar)
import { executeCommand } from '@/lib/platform/actions';

export function SpreadsheetToolbar(props: EditorProps) {
  if (props.currentNote?.type !== 'spreadsheet' && props.currentNote?.type !== 'grid') {
    return null;
  }

  const editorInstanceId = props.currentNote?.id
    ? `spreadsheet-${props.currentNote.id}`
    : undefined;

  const runCommand = (commandId: string) => {
    // Always go through PluginManager.executeCommand. props.context is the
    // navigation bag ({ focusNodeId }), not a PluginContext.
    void executeCommand(commandId, { editorInstanceId });
  };

  const btn =
    'inline-flex items-center justify-center rounded-md px-2.5 py-1 text-xs font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground active:scale-[0.98]';
  const dangerBtn = `${btn} hover:bg-destructive/10 hover:text-destructive`;

  return (
    <div className="flex w-full shrink-0 items-center gap-1 overflow-x-auto border-b border-border/60 bg-background/80 px-2 py-1.5 backdrop-blur-sm">
      <div className="flex items-center gap-0.5 border-r border-border/60 pr-2">
        <button
          type="button"
          className={btn}
          onClick={() => runCommand('readergo.spreadsheet.undo')}
          title="Undo (Ctrl+Z)"
        >
          Undo
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => runCommand('readergo.spreadsheet.redo')}
          title="Redo (Ctrl+Shift+Z)"
        >
          Redo
        </button>
      </div>

      <div className="flex items-center gap-0.5 border-r border-border/60 px-2">
        <button
          type="button"
          className={btn}
          onClick={() => runCommand('readergo.spreadsheet.addRow')}
          title="Insert row below"
        >
          + Row
        </button>
        <button
          type="button"
          className={dangerBtn}
          onClick={() => runCommand('readergo.spreadsheet.deleteRow')}
          title="Delete active row"
        >
          - Row
        </button>
      </div>

      <div className="flex items-center gap-0.5 border-r border-border/60 px-2">
        <button
          type="button"
          className={btn}
          onClick={() => runCommand('readergo.spreadsheet.addColumn')}
          title="Insert column right"
        >
          + Col
        </button>
        <button
          type="button"
          className={dangerBtn}
          onClick={() => runCommand('readergo.spreadsheet.deleteColumn')}
          title="Delete active column"
        >
          - Col
        </button>
      </div>

      <div className="flex items-center gap-0.5 border-r border-border/60 px-2">
        <button
          type="button"
          className={btn}
          onClick={() => runCommand('readergo.spreadsheet.clearCell')}
          title="Clear active cell"
        >
          Clear
        </button>
      </div>

      <div className="flex items-center gap-0.5 pl-2">
        <button
          type="button"
          className={btn}
          onClick={() => runCommand('readergo.spreadsheet.export')}
          title="Download CSV"
        >
          Export CSV
        </button>
      </div>
    </div>
  );
}
