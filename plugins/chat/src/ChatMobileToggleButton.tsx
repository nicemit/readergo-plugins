import { useCallback, useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import {
  CHAT_COMMAND_ACTIVE_PANEL,
  CHAT_COMMAND_IS_OPEN,
  CHAT_COMMAND_TOGGLE,
  CHAT_EVENT_CHANGED,
  CHAT_SOURCE_EVENT_CHANGED,
} from '@readergo/plugin-sdk';
import { getChatPluginContext, useContextEvent } from './pluginHost';

interface ChatMobileToggleButtonProps {
  documentType?: string;
  documentId?: string;
}

export function ChatMobileToggleButton({
  documentType,
  documentId,
}: ChatMobileToggleButtonProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatSurface, setChatSurface] = useState<{
    id: string;
    title: string;
    documentType?: string;
  } | null>(null);

  const refreshSurface = useCallback(() => {
    void (async () => {
      try {
        const ctx = getChatPluginContext();
        const panel = (await ctx.executeCommand(CHAT_COMMAND_ACTIVE_PANEL, {
          documentType,
          documentId,
        })) as { id: string; title: string; documentType?: string } | null;
        setChatSurface(panel ?? null);
      } catch {
        setChatSurface(null);
      }
    })();
  }, [documentType, documentId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const ctx = getChatPluginContext();
        const res = (await ctx.executeCommand(CHAT_COMMAND_IS_OPEN, {})) as {
          open?: boolean;
        } | null;
        if (!cancelled && typeof res?.open === 'boolean') {
          setChatOpen(res.open);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useContextEvent<{ open?: boolean }>(CHAT_EVENT_CHANGED, (payload) => {
    if (typeof payload?.open === 'boolean') setChatOpen(payload.open);
  });
  useContextEvent(CHAT_SOURCE_EVENT_CHANGED, refreshSurface);
  useContextEvent('plugin:activated', refreshSurface);
  useContextEvent('capability:registered', refreshSurface);

  useEffect(() => {
    refreshSurface();
  }, [chatOpen, refreshSurface]);

  return (
    <button
      type="button"
      onClick={() => {
        void getChatPluginContext().executeCommand(CHAT_COMMAND_TOGGLE, {});
      }}
      aria-label={
        chatSurface
          ? chatOpen
            ? `Close ${chatSurface.title}`
            : `Open ${chatSurface.title}`
          : chatOpen
            ? 'Close chat'
            : 'Open chat'
      }
      aria-expanded={chatOpen}
      title={chatSurface?.title ?? (chatOpen ? 'Close chat' : 'Open chat')}
      className={`h-9 min-w-9 px-2 flex items-center justify-center rounded-xl transition-all active:scale-95 ${
        chatOpen
          ? 'bg-primary/20 text-primary border border-primary/30'
          : 'border border-border/60 bg-muted/30 text-foreground/80 hover:bg-muted'
      }`}
    >
      <MessageSquare className="w-4 h-4" />
    </button>
  );
}
