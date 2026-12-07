import { useEffect, useRef } from 'react';
import {
  AGENT_CHAT_PANEL_CAPABILITY_ID,
  CHAT_PANEL_CAPABILITY_ID,
  CHAT_RUNTIME_CAPABILITY_ID,
  type ChatPanelCapability,
  type ChatRuntimeCapability,
  type PluginContext,
} from '@readergo/plugin-sdk';

let activeContext: PluginContext | null = null;
let cachedRuntime: ChatRuntimeCapability | null = null;
let cachedPanelRegistry: ChatPanelCapability | null = null;

export function setChatPluginContext(ctx: PluginContext | null): void {
  activeContext = ctx;
  cachedRuntime = null;
  cachedPanelRegistry = null;
}

export function getChatPluginContext(): PluginContext {
  if (!activeContext) {
    throw new Error('Chat plugin context is not initialized');
  }
  return activeContext;
}

export function setChatRuntime(runtime: ChatRuntimeCapability | null): void {
  cachedRuntime = runtime;
}

export function getChatRuntime(): ChatRuntimeCapability {
  if (!cachedRuntime) {
    throw new Error(`${CHAT_RUNTIME_CAPABILITY_ID} capability is not available`);
  }
  return cachedRuntime;
}

export async function resolveChatRuntime(
  ctx: PluginContext,
): Promise<ChatRuntimeCapability | null> {
  if (cachedRuntime) return cachedRuntime;
  const cap = await ctx.getCapability<ChatRuntimeCapability>(
    CHAT_RUNTIME_CAPABILITY_ID,
  );
  if (cap) cachedRuntime = cap;
  return cap;
}

export async function resolveChatPanelRegistry(
  ctx: PluginContext,
): Promise<ChatPanelCapability | null> {
  if (cachedPanelRegistry) return cachedPanelRegistry;
  const cap =
    (await ctx.getCapability<ChatPanelCapability>(CHAT_PANEL_CAPABILITY_ID)) ||
    (await ctx.getCapability<ChatPanelCapability>(AGENT_CHAT_PANEL_CAPABILITY_ID));
  if (cap) cachedPanelRegistry = cap;
  return cap;
}

export function getChatPanelRegistry(): ChatPanelCapability | null {
  return cachedPanelRegistry;
}

export function useContextEvent<T = unknown>(
  event: string,
  handler: (payload: T) => void,
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const ctx = activeContext;
    if (!ctx) return;
    let cancelled = false;
    let subId: string | null = null;

    void ctx
      .subscribe(event, (payload) => {
        handlerRef.current(payload as T);
      })
      .then((id) => {
        if (cancelled) {
          void ctx.unsubscribe(id);
        } else {
          subId = id;
        }
      });

    return () => {
      cancelled = true;
      if (subId) void ctx.unsubscribe(subId);
    };
  }, [event]);
}
