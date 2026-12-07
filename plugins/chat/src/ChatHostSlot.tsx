import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import {
  AGENT_CHAT_PANEL_CAPABILITY_ID,
  CHAT_COMMAND_CLOSE,
  CHAT_EVENT_CHANGED,
  CHAT_PANEL_CAPABILITY_ID,
  CHAT_SOURCE_COMMAND_GET,
  CHAT_SOURCE_EVENT_CHANGED,
  CHAT_UI_CAPABILITY_ID,
  type ChatPanelCapability,
  type ChatSourceSnapshot,
  type ChatUiCapability,
  type ChatUiPanelProps,
} from '@readergo/plugin-sdk';
import { releaseForeignEditables } from './chatSelection';
import { getChatPluginContext, useContextEvent } from './pluginHost';

const DEFAULT_WIDTH = 420;
const MIN_WIDTH = 320;
const MAX_WIDTH_RATIO = 0.7;
const STORAGE_KEY = 'readergo_chat_dock_width';

function getStoredWidth(): number {
  if (typeof window === 'undefined') return DEFAULT_WIDTH;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WIDTH;
    const parsed = parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= MIN_WIDTH ? parsed : DEFAULT_WIDTH;
  } catch {
    return DEFAULT_WIDTH;
  }
}

export function ChatHostSlot() {
  const [open, setOpen] = useState(false);
  const [Panel, setPanel] = useState<ComponentType<ChatUiPanelProps> | null>(null);
  const [Override, setOverride] = useState<ComponentType<ChatUiPanelProps> | null>(
    null,
  );
  const [stamp, setStamp] = useState(0);
  const [sourceKey, setSourceKey] = useState('');

  const [width, setWidth] = useState<number>(getStoredWidth);
  const [isDragging, setIsDragging] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  const dragStartX = useRef(0);
  const dragStartWidth = useRef(width);

  useEffect(() => {
    const checkDesktop = () => {
      setIsDesktop(window.innerWidth >= 1024);
    };
    checkDesktop();
    window.addEventListener('resize', checkDesktop);
    return () => window.removeEventListener('resize', checkDesktop);
  }, []);

  useContextEvent<{ capabilityId?: string }>('capability:registered', (data) => {
    if (
      data?.capabilityId === CHAT_UI_CAPABILITY_ID ||
      data?.capabilityId === CHAT_PANEL_CAPABILITY_ID ||
      data?.capabilityId === AGENT_CHAT_PANEL_CAPABILITY_ID
    ) {
      setStamp((value) => value + 1);
    }
  });
  useContextEvent<{ document?: { documentId?: string; documentType?: string } | null }>(
    CHAT_SOURCE_EVENT_CHANGED,
    (payload) => {
      const doc = payload?.document;
      setSourceKey(doc ? `${doc.documentType || ''}:${doc.documentId || ''}` : '');
    },
  );
  useContextEvent('plugin:activated', () => setStamp((value) => value + 1));
  useContextEvent<{ open?: boolean }>(CHAT_EVENT_CHANGED, (payload) => {
    if (typeof payload?.open === 'boolean') setOpen(payload.open);
  });

  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | undefined;
    void (async () => {
      const ctx = getChatPluginContext();
      const capability = await ctx.getCapability<ChatUiCapability>(CHAT_UI_CAPABILITY_ID);
      if (!capability || cancelled) return;
      setPanel(() => capability.Panel);
      setOpen(capability.isOpen());
      unsub = capability.subscribe((next) => {
        if (!cancelled) setOpen(next);
      });
    })();
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [stamp]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ctx = getChatPluginContext();
      const snap = (await ctx.executeCommand(
        CHAT_SOURCE_COMMAND_GET,
        {},
      )) as ChatSourceSnapshot | null;
      const registry =
        (await ctx.getCapability<ChatPanelCapability>(CHAT_PANEL_CAPABILITY_ID)) ||
        (await ctx.getCapability<ChatPanelCapability>(AGENT_CHAT_PANEL_CAPABILITY_ID));
      const next = registry?.resolve({
        documentType: snap?.document?.documentType,
        documentId: snap?.document?.documentId,
      });
      if (!cancelled) setOverride(() => next ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [stamp, sourceKey, open]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragStartX.current = e.clientX;
      dragStartWidth.current = width;
      setIsDragging(true);

      const onPointerMove = (moveEvent: PointerEvent) => {
        const deltaX = dragStartX.current - moveEvent.clientX;
        const maxWidth = Math.max(
          MIN_WIDTH,
          Math.floor(window.innerWidth * MAX_WIDTH_RATIO),
        );
        const nextWidth = Math.min(
          Math.max(MIN_WIDTH, dragStartWidth.current + deltaX),
          maxWidth,
        );
        setWidth(nextWidth);
      };

      const onPointerUp = (upEvent: PointerEvent) => {
        setIsDragging(false);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);

        const deltaX = dragStartX.current - upEvent.clientX;
        const maxWidth = Math.max(
          MIN_WIDTH,
          Math.floor(window.innerWidth * MAX_WIDTH_RATIO),
        );
        const finalWidth = Math.min(
          Math.max(MIN_WIDTH, dragStartWidth.current + deltaX),
          maxWidth,
        );
        setWidth(finalWidth);
        try {
          localStorage.setItem(STORAGE_KEY, String(finalWidth));
        } catch {
          // ignore
        }
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    },
    [width],
  );

  const handleDoubleClick = useCallback(() => {
    setWidth(DEFAULT_WIDTH);
    try {
      localStorage.setItem(STORAGE_KEY, String(DEFAULT_WIDTH));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (isDragging) {
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
      return () => {
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
      };
    }
  }, [isDragging]);

  const Active = Override ?? Panel;
  if (!open || !Active) return null;

  return (
    <div
      className={`fixed inset-0 z-[60] flex justify-end bg-black/40 lg:static lg:z-auto lg:shrink-0 lg:bg-transparent ${
        isDragging ? 'select-none' : ''
      }`}
      // Desktop layout is inline on purpose: lg: utilities live in this plugin's
      // repo, which the host's Tailwind never scans, so they were never generated.
      style={
        isDesktop
          ? {
              position: 'static',
              zIndex: 'auto',
              flexShrink: 0,
              background: 'transparent',
              width: `${width}px`,
            }
          : undefined
      }
    >
      <button
        type="button"
        className="absolute inset-0 lg:hidden"
        aria-label="Close chat"
        onClick={() => {
          void getChatPluginContext().executeCommand(CHAT_COMMAND_CLOSE, {});
        }}
      />
      <div
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-background"
        style={isDesktop ? { maxWidth: 'none' } : undefined}
        onPointerDownCapture={(event) => {
          releaseForeignEditables(event.currentTarget);
        }}
      >
        <div
          onPointerDown={handlePointerDown}
          onDoubleClick={handleDoubleClick}
          className="absolute -left-1.5 top-0 bottom-0 w-3 cursor-col-resize z-30 group"
          style={{ display: isDesktop ? 'block' : 'none' }}
          title="Drag to resize chat panel (Double-click to reset)"
          role="separator"
          aria-orientation="vertical"
          aria-valuenow={width}
        >
          <div
            className={`absolute left-1 top-0 bottom-0 w-[2px] transition-colors ${
              isDragging
                ? 'bg-primary shadow-xs shadow-primary/50'
                : 'bg-transparent group-hover:bg-primary/60'
            }`}
          />
        </div>

        <Active
          variant="dock"
          onClose={() => {
            void getChatPluginContext().executeCommand(CHAT_COMMAND_CLOSE, {});
          }}
        />
      </div>
    </div>
  );
}
