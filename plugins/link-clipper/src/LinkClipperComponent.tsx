'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { executeCommand } from '@/lib/platform/actions';
import { HOST_COMMAND_CLIP, type ClipUrlPayload } from './contract';

interface FolderOption {
  id: string;
  name: string;
}

function folderListFrom(value: unknown): FolderOption[] {
  const list = Array.isArray(value)
    ? value
    : value && typeof value === 'object' && Array.isArray((value as { data?: unknown }).data)
      ? ((value as { data: unknown[] }).data)
      : [];
  return list
    .filter((item): item is { id: string; name?: string } =>
      Boolean(item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'),
    )
    .map((item) => ({ id: item.id, name: item.name || 'Untitled folder' }));
}

export function LinkClipperComponent() {
  const [url, setUrl] = useState('');
  const [folders, setFolders] = useState<FolderOption[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [isClipping, setIsClipping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    executeCommand('readergo.folder.list')
      .then((res) => setFolders(folderListFrom(res)))
      .catch((err) => console.error('[LinkClipper] Failed to load folders:', err));
  }, []);

  const handleClip = useCallback(async () => {
    const target = url.trim();
    if (!target || isClipping) return;

    setIsClipping(true);
    setError(null);
    setSuccess(null);

    try {
      const payload: ClipUrlPayload = {
        url: target,
        folderId: selectedFolderId || undefined,
      };
      const newNote = await executeCommand<{ id?: string; title?: string } | null>(
        HOST_COMMAND_CLIP,
        payload,
      );
      if (!newNote || !newNote.id) {
        throw new Error('Failed to create note.');
      }
      setSuccess(`Clipped to "${newNote.title || 'new note'}".`);
      setUrl('');
    } catch (err: unknown) {
      console.error('[LinkClipper] Clipping failed:', err);
      const message = err instanceof Error ? err.message : 'Failed to clip URL.';
      setError(message.replace(/^\[Command\] Failed: [^→]+→\s*/, ''));
    } finally {
      setIsClipping(false);
    }
  }, [isClipping, selectedFolderId, url]);

  return (
    <div className="p-4 flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">
          Link Clipper
        </h3>
        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
          Clips public articles in Local Runtime into clean, readable notes.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 p-2 rounded"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="text-xs text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/20 p-2 rounded"
        >
          {success}
        </div>
      )}

      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void handleClip();
        }}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="link-clipper-url" className="text-xs text-gray-600 dark:text-gray-400">
            Article URL
          </label>
          <input
            id="link-clipper-url"
            type="text"
            inputMode="url"
            autoComplete="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com/article"
            className="w-full px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            disabled={isClipping}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="link-clipper-folder" className="text-xs text-gray-600 dark:text-gray-400">
            Save to folder
          </label>
          <select
            id="link-clipper-folder"
            value={selectedFolderId}
            onChange={(event) => setSelectedFolderId(event.target.value)}
            className="w-full px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
            disabled={isClipping}
          >
            <option value="">No folder (root)</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={isClipping || !url.trim()}
          className="mt-1 w-full py-2 bg-blue-600 text-white rounded text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
        >
          {isClipping ? (
            <>
              <span className="inline-block h-3 w-3 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              Clipping...
            </>
          ) : (
            'Clip Note'
          )}
        </button>
      </form>
    </div>
  );
}
