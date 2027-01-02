'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import type { EditorProps } from '@readergo/plugin-sdk';
import { PluginRuntimeProvider, usePlugin } from '@readergo/plugin-sdk';
import { CanvasPlugin } from './CanvasPlugin';
import { serializeCanvasForPersist } from './persist';
import { normalizeCanvasData } from './canvasData';
import type { CanvasNode, CanvasState } from './types';
import { CanvasHostAPIProvider } from './ui/CanvasHostAPIContext';
import { createCanvasHostAPI } from './ui/createCanvasHostAPI';

type CurrentNote = NonNullable<EditorProps['currentNote']> & { data?: unknown };

export { normalizeCanvasData } from './canvasData';

function CanvasDocumentSync({
  currentNote,
  onDataChange,
}: {
  currentNote: CurrentNote | null | undefined;
  onDataChange?: (data: ReturnType<typeof serializeCanvasForPersist>) => void;
}) {
  const { actions, state } = usePlugin() as {
    state: CanvasState;
    actions: { HYDRATE_REPLACE: (s: CanvasState) => void };
  };

  const docSnapshot = useMemo(() => JSON.stringify(normalizeCanvasData(currentNote?.data)), [currentNote?.data]);
  const lastDocSnapshotRef = useRef<string | null>(null);
  const lastPushedRef = useRef<string>('');
  const skipNextPushRef = useRef(false);
  const onDataChangeRef = useRef(onDataChange);
  onDataChangeRef.current = onDataChange;

  useEffect(() => {
    const normalized = normalizeCanvasData(currentNote?.data);
    if (lastDocSnapshotRef.current === docSnapshot) return;
    lastDocSnapshotRef.current = docSnapshot;
    skipNextPushRef.current = true;
    actions.HYDRATE_REPLACE(normalized);
    lastPushedRef.current = JSON.stringify(serializeCanvasForPersist(normalized));
  }, [currentNote?.id, docSnapshot, actions]);

  useEffect(() => {
    const cb = onDataChangeRef.current;
    if (!cb) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }
    const payload = serializeCanvasForPersist(state);
    const serialized = JSON.stringify(payload);
    if (serialized === lastPushedRef.current) return;
    lastPushedRef.current = serialized;
    cb(payload);
  }, [state]);

  return null;
}

export function CanvasDocumentEditor(props: EditorProps) {
  const { currentNote, onDataChange } = props;
  const Render = CanvasPlugin.render;

  const hostApi = useMemo(
    () =>
      createCanvasHostAPI({
        notes: props.notes as Array<{ id?: string; title?: string; type?: string; content?: string; data?: unknown }> | undefined,
        currentNote: currentNote as CurrentNote | null | undefined,
        content: props.content,
        onNavigateToNote: props.onNavigateToNote,
      }),
    [currentNote, props.content, props.notes, props.onNavigateToNote],
  );

  if (!currentNote?.id) return null;
  const note = currentNote as CurrentNote;

  return (
    <div key={note.id} className="h-full w-full min-h-0 flex flex-col overflow-hidden">
      <PluginRuntimeProvider plugin={CanvasPlugin}>
        <CanvasHostAPIProvider value={hostApi}>
          <CanvasDocumentSync
            currentNote={note}
            onDataChange={onDataChange as ((d: ReturnType<typeof serializeCanvasForPersist>) => void) | undefined}
          />
          <Render />
        </CanvasHostAPIProvider>
      </PluginRuntimeProvider>
    </div>
  );
}
