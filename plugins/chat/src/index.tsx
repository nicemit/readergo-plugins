import type { Plugin, PluginContext, PluginManifest } from '@readergo/plugin-sdk';
import {
  ACTIVITY_BAR_CAPABILITY,
  AGENT_CHAT_PANEL_CAPABILITY_ID,
  AGENT_CHAT_UI_CAPABILITY_ID,
  AGENT_CHAT_UI_COMMAND_ACTIVE_PANEL,
  AGENT_CHAT_UI_COMMAND_CLOSE,
  AGENT_CHAT_UI_COMMAND_IS_OPEN,
  AGENT_CHAT_UI_COMMAND_OPEN,
  AGENT_CHAT_UI_COMMAND_TOGGLE,
  AGENT_CHAT_UI_EVENT_CHANGED,
  CHAT_COMMAND_ACTIVE_PANEL,
  CHAT_COMMAND_CLOSE,
  CHAT_COMMAND_IS_OPEN,
  CHAT_COMMAND_OPEN,
  CHAT_COMMAND_TOGGLE,
  CHAT_EVENT_CHANGED,
  CHAT_PANEL_CAPABILITY_ID,
  CHAT_SOURCE_COMMAND_GET,
  CHAT_UI_CAPABILITY_ID,
  titleFromPanelId,
  withAiCue,
  type ChatOpenPayload,
  type ChatPanelCapability,
  type ChatSourceSnapshot,
  type ChatUiCapability,
} from '@readergo/plugin-sdk';
import { MessageSquare } from 'lucide-react';
import { ChatHostSlot } from './ChatHostSlot';
import { ChatMobileToggleButton } from './ChatMobileToggleButton';
import { ChatUiPanel } from './ChatUiPanel';
import {
  resolveChatPanelRegistry,
  resolveChatRuntime,
  setChatPluginContext,
} from './pluginHost';

export { ChatHostSlot } from './ChatHostSlot';
export { ChatUiPanel } from './ChatUiPanel';
export const CHAT_ACTIVITY_ITEM_ID = 'chat';

const manifest: PluginManifest = {
  id: 'readergo.chat.default',
  name: 'Chat',
  description:
    'Default AI chat panel, activity bar entry, and mobile toggle. Replaceable by any chat-ui plugin.',
  version: '0.1.0',
  category: 'ai',
  provides: [
    CHAT_UI_CAPABILITY_ID,
    AGENT_CHAT_UI_CAPABILITY_ID,
    ACTIVITY_BAR_CAPABILITY,
    'extension-slot',
  ],
  requires: [],
  permissions: ['ai:use'],
};

function createCapability(context: PluginContext): ChatUiCapability {
  let open = false;
  const listeners = new Set<(open: boolean) => void>();
  const threadListeners = new Set<(conversationId: string) => void>();

  const setOpen = (next: boolean) => {
    if (open === next) return;
    open = next;
    for (const listener of listeners) listener(open);
    if (open) {
      void context.emit('workbench:closeMobileDrawers', {});
    }
    void context.emit(CHAT_EVENT_CHANGED, { open, id: CHAT_ACTIVITY_ITEM_ID });
    void context.emit(AGENT_CHAT_UI_EVENT_CHANGED, { open, id: CHAT_ACTIVITY_ITEM_ID });
  };

  return {
    id: CHAT_ACTIVITY_ITEM_ID,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    isOpen: () => open,
    Panel: ChatUiPanel,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    openThread(conversationId: string) {
      const id = conversationId.trim();
      if (!id) return;
      for (const listener of threadListeners) listener(id);
      setOpen(true);
    },
    subscribeThreads(listener) {
      threadListeners.add(listener);
      return () => {
        threadListeners.delete(listener);
      };
    },
  };
}

export const DefaultChatPlugin: Plugin = {
  manifest,
  async activate(context) {
    setChatPluginContext(context);
    await resolveChatRuntime(context);
    await resolveChatPanelRegistry(context);

    const capability = createCapability(context);
    await context.registerCapability(CHAT_UI_CAPABILITY_ID, capability);
    await context.registerCapability(AGENT_CHAT_UI_CAPABILITY_ID, capability);

    // exclusiveGroup: only one chat UI renders, chosen by the host.
    await context.registerCapability('extension-slot', {
      id: 'readergo.chat.default.shell-dock',
      slotId: 'shell-right-dock',
      order: 100,
      ownerId: manifest.id,
      exclusiveGroup: 'chat-ui',
      component: ChatHostSlot,
    });

    await context.registerCapability('extension-slot', {
      id: 'readergo.chat.default.mobile-toggle',
      slotId: 'mobile-top-bar-actions',
      order: 100,
      ownerId: manifest.id,
      exclusiveGroup: 'chat-ui',
      component: ChatMobileToggleButton,
    });

    await context.registerCapability(ACTIVITY_BAR_CAPABILITY, {
      id: CHAT_ACTIVITY_ITEM_ID,
      icon: withAiCue(MessageSquare),
      label: 'Chat',
      order: 900,
      position: 'bottom',
      isActive: () => capability.isOpen(),
      subscribeActive: (listener: (active: boolean) => void) =>
        capability.subscribe(listener),
      onClick: () => {
        capability.toggle();
      },
    });

    const openHandler = async (payload?: ChatOpenPayload) => {
      if (payload?.conversationId) {
        capability.openThread?.(payload.conversationId);
      } else {
        capability.open();
      }
      return { open: true };
    };
    const closeHandler = async () => {
      capability.close();
      return { open: false };
    };
    const toggleHandler = async () => {
      capability.toggle();
      return { open: capability.isOpen() };
    };
    const isOpenHandler = async () => ({ open: capability.isOpen() });
    const activePanelHandler = async (payload?: {
      documentType?: string;
      documentId?: string;
    }) => {
      const snap = (await context.executeCommand(
        CHAT_SOURCE_COMMAND_GET,
        {},
      )) as ChatSourceSnapshot | null;
      const documentType =
        payload?.documentType || snap?.document?.documentType;
      const documentId = payload?.documentId || snap?.document?.documentId;
      const panels =
        (await context.getCapability<ChatPanelCapability>(CHAT_PANEL_CAPABILITY_ID)) ||
        (await context.getCapability<ChatPanelCapability>(
          AGENT_CHAT_PANEL_CAPABILITY_ID,
        ));
      const registration = panels?.resolveRegistration?.({
        documentType,
        documentId,
      });
      if (!registration) return null;
      return {
        id: registration.id,
        title: registration.title || titleFromPanelId(registration.id),
        documentType,
      };
    };

    // Canonical commands
    await context.registerCommand({
      id: CHAT_COMMAND_OPEN,
      title: 'Open Chat',
      handler: openHandler,
    });
    await context.registerCommand({
      id: CHAT_COMMAND_CLOSE,
      title: 'Close Chat',
      handler: closeHandler,
    });
    await context.registerCommand({
      id: CHAT_COMMAND_TOGGLE,
      title: 'Toggle Chat',
      handler: toggleHandler,
    });
    await context.registerCommand({
      id: CHAT_COMMAND_IS_OPEN,
      title: 'Is Chat Open',
      handler: isOpenHandler,
    });
    await context.registerCommand({
      id: CHAT_COMMAND_ACTIVE_PANEL,
      title: 'Active Chat Panel',
      handler: activePanelHandler,
    });

    // Legacy command aliases
    await context.registerCommand({
      id: AGENT_CHAT_UI_COMMAND_OPEN,
      title: 'Open Agent Chat',
      handler: openHandler,
    });
    await context.registerCommand({
      id: AGENT_CHAT_UI_COMMAND_CLOSE,
      title: 'Close Agent Chat',
      handler: closeHandler,
    });
    await context.registerCommand({
      id: AGENT_CHAT_UI_COMMAND_TOGGLE,
      title: 'Toggle Agent Chat',
      handler: toggleHandler,
    });
    await context.registerCommand({
      id: AGENT_CHAT_UI_COMMAND_IS_OPEN,
      title: 'Is Agent Chat Open',
      handler: isOpenHandler,
    });
    await context.registerCommand({
      id: AGENT_CHAT_UI_COMMAND_ACTIVE_PANEL,
      title: 'Active Agent Chat Panel',
      handler: activePanelHandler,
    });

    await context.log.info('readergo.chat.default ready');
  },
  async deactivate() {
    setChatPluginContext(null);
  },
};

export default DefaultChatPlugin;
