import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import type {
  AgentChatChunk,
  AgentChatRequest,
  AgentChatSource,
  AgentChatStatusInput,
  AgentSdkInfo,
  ChatConversationSummary,
  ChatRunInfo,
  ChatRunState,
  ChatStoreProviderInfo,
  EmbeddingsProviderInfo,
  EmbeddingsRequest,
  GenerativeUiSpec,
  LlmChatProviderInfo,
  VectorStoreProviderInfo,
  VectorUpsertInput,
  WebSearchProviderInfo,
} from '@readergo/plugin-contracts';
import {
  AGENT_CHAT_MAX_CONTENT_CHARS,
  AGENT_TOOL_STEP_DEFAULT,
  AGENT_TOOL_STEP_MAX,
  AGENT_TOOL_STEP_MIN,
  GENERATIVE_UI_CAPABILITY_ID,
  GENERATIVE_UI_METADATA_SPEC_KEY,
  chatVectorNamespace,
  clampAgentToolSteps,
  readChatRunInfo,
} from '@readergo/plugin-contracts';
import type {
  ChatLlmProviderSelection as LlmProviderSelection,
  ChatMemorySelection as MemorySelection,
  ChatModelUiCapability,
  ChatModelUiPanelProps,
  ChatRuntimeConnectionState as RuntimeConnectionState,
  ChatRuntimeStatusMeta as RuntimeStatusMeta,
  ChatSourceSnapshot,
  ChatWebSearchSelection as WebSearchSelection,
  ChatUiCapability,
  GenerativeUiHostCapability,
  Space,
} from '@readergo/plugin-sdk';
import {
  AiMark,
  CHAT_DEFAULT_EMBEDDINGS_MODEL as DEFAULT_EMBEDDINGS_MODEL,
  CHAT_LOCAL_EMBEDDINGS_ID as LOCAL_EMBEDDINGS_ID,
  CHAT_MODEL_UI_CAPABILITY_ID,
  CHAT_OPENROUTER_EMBEDDINGS_ID as OPENROUTER_EMBEDDINGS_ID,
  CHAT_SOURCE_COMMAND_CLEAR_SELECTION,
  CHAT_SOURCE_COMMAND_GET,
  CHAT_SOURCE_COMMAND_GET_SOURCE,
  CHAT_SOURCE_EVENT_CHANGED,
  CHAT_UI_CAPABILITY_ID,
  isRuntimeFilesystemSpace,
  selectPersona,
  titleFromPanelId,
} from '@readergo/plugin-sdk';
import {
  getChatPanelRegistry,
  getChatPluginContext,
  getChatRuntime,
  useContextEvent as usePluginEvent,
} from './pluginHost';
import { ChatMessageBubble } from './ChatMessageBubble';
import { formatAbsoluteTime, formatRelativeTime } from './formatRelativeTime';
import { releaseForeignEditables, selectionIsInside } from './chatSelection';
import { newThreadId, pickDocumentThread } from './threadSelection';
import {
  VaultSlotBinder,
  embeddingsConfigPluginId,
  llmConfigPluginId,
  pluginSecretAvailable,
} from './VaultSlotBinder';

const executeCommand = <T = unknown>(commandId: string, payload?: unknown): Promise<T> =>
  getChatPluginContext().executeCommand(commandId, payload) as Promise<T>;

const ensureRuntimeConnection = () => getChatRuntime().ensureConnection();
const enableRuntimeAutoReconnect = (enabled?: boolean) =>
  getChatRuntime().enableAutoReconnect(enabled);
const getRuntimeConnectionState = () => getChatRuntime().getConnectionState();
const getRuntimeStatusMeta = () => getChatRuntime().getStatusMeta();
const onRuntimeConnectionState = (listener: (s: RuntimeConnectionState) => void) =>
  getChatRuntime().onConnectionState(listener);
const onRuntimeStatusMeta = (listener: (m: RuntimeStatusMeta) => void) =>
  getChatRuntime().onStatusMeta(listener);
const sendAgentChat = (
  req: AgentChatRequest,
  options?: { onChunk?: (c: AgentChatChunk) => void; signal?: AbortSignal },
) => getChatRuntime().sendAgentChat(req, options);
const cancelAgentChat = (runId: string) => getChatRuntime().cancelAgentChat(runId);
const getAgentChatStatus = (input?: AgentChatStatusInput) =>
  getChatRuntime().getAgentChatStatus(input);
const listAgentSdks = () => getChatRuntime().listAgentSdks();
const listLlmChatProviders = () => getChatRuntime().listLlmChatProviders();
const listChatStores = () => getChatRuntime().listChatStores();
const listEmbeddingsProviders = () => getChatRuntime().listEmbeddingsProviders();
const listWebSearchProviders = () => getChatRuntime().listWebSearchProviders();
const listVectorStores = () => getChatRuntime().listVectorStores();
const listChatConversations = (input: {
  providerId: string;
  spaceId?: string;
  surfaceId?: string;
  documentId?: string;
  limit?: number;
}) => getChatRuntime().listChatConversations(input);
const getChatConversation = (input: { providerId: string; conversationId: string }) =>
  getChatRuntime().getChatConversation(input);
const createChatConversation = (input: {
  providerId: string;
  id?: string;
  title?: string;
  spaceId?: string;
  agentSdkId?: string;
  agentLabel?: string;
  surfaceId?: string;
  documentId?: string;
}) => getChatRuntime().createChatConversation(input);
const deleteChatConversation = (input: { providerId: string; conversationId: string }) =>
  getChatRuntime().deleteChatConversation(input);
const appendChatMessage = (input: {
  providerId: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  id?: string;
  metadata?: Record<string, unknown>;
}) => getChatRuntime().appendChatMessage(input);
const updateChatMessage = (input: {
  providerId: string;
  conversationId: string;
  messageId: string;
  content: string;
  metadata?: Record<string, unknown>;
}) => getChatRuntime().updateChatMessage(input);
const embedTexts = (input: EmbeddingsRequest) => getChatRuntime().embedTexts(input);
const upsertVectors = (input: VectorUpsertInput) => getChatRuntime().upsertVectors(input);
const subscribeChatRuns = (listener: (state: ChatRunState) => void) =>
  getChatRuntime().subscribeChatRuns(listener);
const listChatRunStates = () => getChatRuntime().listChatRunStates();
const getChatRunState = (conversationId: string) =>
  getChatRuntime().getChatRunState(conversationId);
const setFocusedChatConversation = (conversationId: string | null) =>
  getChatRuntime().setFocusedChatConversation(conversationId);
const disconnectRuntimeHost = () => getChatRuntime().disconnect();
const listBrowserAgentToolSpecs = () => getChatRuntime().listBrowserTools();
const loadLlmProviderSelection = () => getChatRuntime().getLlmSelection();
const saveLlmProviderSelection = (selection: LlmProviderSelection) =>
  getChatRuntime().setLlmSelection(selection);
const loadAgentSdkSelection = () => getChatRuntime().getAgentSdkSelection();
const saveAgentSdkSelection = (id: string) => getChatRuntime().setAgentSdkSelection(id);
const loadAgentToolSteps = () => getChatRuntime().getAgentToolSteps();
const saveAgentToolSteps = (value: number) => getChatRuntime().setAgentToolSteps(value);
const loadMemorySelection = () => getChatRuntime().getMemorySelection();
const saveMemorySelection = (selection: MemorySelection) =>
  getChatRuntime().setMemorySelection(selection);
const resolveMemorySelection = (input: {
  saved: MemorySelection;
  chatStoreIds: string[];
  embeddingsIds: string[];
  vectorStoreIds: string[];
  hasLlmApiKey: boolean;
}) => getChatRuntime().resolveMemorySelection(input);
const loadWebSearchSelection = () => getChatRuntime().getWebSearchSelection();
const saveWebSearchSelection = (selection: WebSearchSelection) =>
  getChatRuntime().setWebSearchSelection(selection);
const resolveWebSearchSelection = (input: {
  saved: WebSearchSelection;
  providerIds: string[];
}) => getChatRuntime().resolveWebSearchSelection(input);
import {
  SlidersHorizontal,
  SquarePen,
  X,
  ChevronDown,
  ChevronUp,
  Send,
  Square,
  FileText,
  Scissors,
  Folder,
  Database,
  BrainCircuit,
  Cpu,
  Info,
  Trash2,
  HardDrive,
  MessageSquare,
  History,
  Pin,
  Search,
  Bot,
} from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  createdAt?: number;
  source?: AgentChatSource;
  uiSpec?: GenerativeUiSpec | null;
  runInfo?: ChatRunInfo;
}

/** Set the text of the last assistant message. Used to re-attach to a live run. */
function withLastAssistantText(messages: ChatMessage[], text: string): ChatMessage[] {
  const next = [...messages];
  for (let i = next.length - 1; i >= 0; i -= 1) {
    if (next[i]?.role === 'assistant') {
      next[i] = { ...next[i], text };
      return next;
    }
  }
  return messages;
}

function readUiSpecFromMetadata(
  metadata: Record<string, unknown> | undefined,
): GenerativeUiSpec | null {
  const raw = metadata?.[GENERATIVE_UI_METADATA_SPEC_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const spec = raw as GenerativeUiSpec;
  if (typeof spec.root !== 'string' || !spec.elements || typeof spec.elements !== 'object') {
    return null;
  }
  return spec;
}

export interface AgentChatPanelProps {
  /** Dock hides setup until asked and can minimize back to a button. */
  variant?: 'page' | 'dock';
  onMinimize?: () => void;
  onClose?: () => void;
}

const PROMPT_STARTERS = [
  {
    icon: '📝',
    title: 'Summarize Document',
    prompt: 'Please provide a clear and concise summary of this document, highlighting the top 3 key takeaways.',
  },
  {
    icon: '🎯',
    title: 'Extract Action Items',
    prompt: 'Extract all action items, tasks, and next steps mentioned or implied in this document as a clean markdown checklist.',
  },
  {
    icon: '💡',
    title: 'Brainstorm Ideas',
    prompt: 'Based on this document, brainstorm 4-5 related ideas, counter-perspectives, or creative angles to expand this work.',
  },
  {
    icon: '✨',
    title: 'Critique & Polish',
    prompt: 'Review this text for clarity, tone, and grammar, and suggest specific ways to sharpen its arguments or prose.',
  },
];

/** Protocol failures arrive as { code, message }, not Error. */
function errorText(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object') {
    const record = err as { message?: unknown; code?: unknown };
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message;
    }
    if (typeof record.code === 'string' && record.code.trim()) {
      return record.code;
    }
  }
  return 'Chat request failed';
}

function groupConversationsByDate(convs: ChatConversationSummary[]) {
  const now = new Date();
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const yesterdayStart = todayStart - 86400000;
  const sevenDaysStart = todayStart - 6 * 86400000;

  const groups: { label: string; items: ChatConversationSummary[] }[] = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Previous 7 Days', items: [] },
    { label: 'Older', items: [] },
  ];

  for (const c of convs) {
    const time = c.updatedAt || c.createdAt || 0;
    if (time >= todayStart) {
      groups[0].items.push(c);
    } else if (time >= yesterdayStart) {
      groups[1].items.push(c);
    } else if (time >= sevenDaysStart) {
      groups[2].items.push(c);
    } else {
      groups[3].items.push(c);
    }
  }

  return groups.filter((g) => g.items.length > 0);
}

const CONTEXT_HISTORY_TURNS = 12;
const CONTEXT_TURN_CHAR_CAP = 8_000;
/** Tools and space listing are not measured exactly. */
const CONTEXT_OVERHEAD_CHARS = 2_500;

function estimateContextBudget(input: {
  documentContent?: string;
  selectionText?: string;
  messages: Array<{ role: string; text: string }>;
  draft: string;
}) {
  const doc = (input.documentContent ?? '').slice(0, AGENT_CHAT_MAX_CONTENT_CHARS).length;
  const selection = (input.selectionText ?? '').length;
  const history = input.messages
    .filter(
      (item) =>
        (item.role === 'user' || item.role === 'assistant') && item.text.trim(),
    )
    .slice(-CONTEXT_HISTORY_TURNS)
    .reduce((sum, item) => sum + Math.min(item.text.length, CONTEXT_TURN_CHAR_CAP), 0);
  const draft = input.draft.length;
  const used = doc + selection + history + draft + CONTEXT_OVERHEAD_CHARS;
  const budget = AGENT_CHAT_MAX_CONTENT_CHARS;
  const ratio = Math.min(1, used / budget);
  return {
    doc,
    selection,
    history,
    draft,
    overhead: CONTEXT_OVERHEAD_CHARS,
    used,
    budget,
    ratio,
  };
}

function agentNameFor(
  agentSdkId: string | undefined,
  agentSdks: AgentSdkInfo[],
): string | undefined {
  if (!agentSdkId) return undefined;
  return agentSdks.find((sdk) => sdk.id === agentSdkId)?.name ?? agentSdkId;
}

function messagesFromStore(
  stored: Array<{
    id: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    createdAt?: number;
    metadata?: Record<string, unknown>;
  }>,
  streamedAssistant: string,
  fallbackRunInfo?: ChatRunInfo,
  fallbackMode: 'all' | 'last' = 'all',
): {
  messages: ChatMessage[];
  assistantText: string;
} {
  let lastAssistantIndex = -1;
  for (let index = stored.length - 1; index >= 0; index -= 1) {
    if (stored[index]?.role === 'assistant') {
      lastAssistantIndex = index;
      break;
    }
  }
  const messages: ChatMessage[] = stored.map((item, index) => ({
    id: item.id,
    role: item.role,
    text: item.content,
    createdAt: item.createdAt,
    uiSpec: readUiSpecFromMetadata(item.metadata),
    runInfo:
      item.role === 'assistant'
        ? readChatRunInfo(item.metadata) ??
          (fallbackMode === 'all' || index === lastAssistantIndex
            ? fallbackRunInfo
            : undefined)
        : undefined,
  }));
  const lastAssistant = [...messages].reverse().find((item) => item.role === 'assistant');
  const storedText = lastAssistant?.text.trim() ?? '';
  const streamed = streamedAssistant.trim();
  if (lastAssistant && !storedText && streamed) {
    lastAssistant.text = streamedAssistant;
  }
  return {
    messages,
    assistantText: lastAssistant?.text.trim() ? lastAssistant.text : streamedAssistant,
  };
}

/**
 * Attach a presentation to the latest assistant turn and persist metadata.
 * Only presentations newer than `minPresentedAt` count - otherwise the previous
 * turn's present_ui card is re-attached and the user sees the same A/B UI again.
 */
async function attachUiSpecToLatestAssistant(
  messages: ChatMessage[],
  presentation:
    | { spec: GenerativeUiSpec; presentedAt?: number }
    | null
    | undefined,
  persist?: { providerId: string; conversationId: string },
  minPresentedAt = 0,
): Promise<ChatMessage[]> {
  if (!presentation) return messages;
  const presentedAt =
    typeof presentation.presentedAt === 'number' ? presentation.presentedAt : 0;
  if (presentedAt <= minPresentedAt) return messages;
  const lastAssistant = [...messages].reverse().find((item) => item.role === 'assistant');
  if (!lastAssistant) return messages;
  if (!lastAssistant.uiSpec) {
    lastAssistant.uiSpec = presentation.spec;
  }
  if (!persist || !lastAssistant.uiSpec) return messages;
  // Skip ephemeral client ids (a_…) - host durable ids only.
  if (lastAssistant.id.startsWith('a_') || lastAssistant.id.startsWith('u_')) {
    return messages;
  }
  try {
    await updateChatMessage({
      providerId: persist.providerId,
      conversationId: persist.conversationId,
      messageId: lastAssistant.id,
      content: lastAssistant.text,
      metadata: {
        [GENERATIVE_UI_METADATA_SPEC_KEY]: lastAssistant.uiSpec,
      },
    });
  } catch {
    // Store may be mid-migration; UI still shows for this session.
  }
  return messages;
}

function formatContextUsage(used: number, ratio: number): string {
  if (ratio < 0.08) {
    return used >= 1000 ? `${Math.round(used / 1000)}k` : String(used);
  }
  return `${Math.round(ratio * 100)}%`;
}

/**
 * After a relay/transport drop, keep polling host status + chat-store until
 * the durable run finishes (or times out).
 */
async function recoverDurableAssistantTurn(options: {
  providerId: string;
  conversationId: string;
  runId?: string | null;
  onPartial?: (text: string) => void;
  onTerminal?: (message: string) => void;
  timeoutMs?: number;
}): Promise<boolean> {
  const timeoutMs = options.timeoutMs ?? 10 * 60 * 1000;
  const started = Date.now();
  let sawRunning = false;

  while (Date.now() - started < timeoutMs) {
    try {
      const status = await getAgentChatStatus({
        conversationId: options.conversationId,
        runId: options.runId || undefined,
      });
      if (status.partialText) {
        options.onPartial?.(status.partialText);
      }
      if (status.active || status.state === 'running') {
        sawRunning = true;
      } else if (status.state === 'done' || status.state === 'error' || status.state === 'cancelled') {
        const conversation = await getChatConversation({
          providerId: options.providerId,
          conversationId: options.conversationId,
        });
        const lastAssistant = conversation?.messages
          .slice()
          .reverse()
          .find((item) => item.role === 'assistant');
        if (lastAssistant?.content) {
          options.onPartial?.(lastAssistant.content);
        }
        const ok = status.state === 'done' || Boolean(lastAssistant?.content.trim());
        if (!ok) {
          options.onTerminal?.(
            status.message ||
              'The host run stopped before it wrote a reply. Retry the last message.',
          );
        }
        return ok;
      } else if (!status.active && sawRunning) {
        const conversation = await getChatConversation({
          providerId: options.providerId,
          conversationId: options.conversationId,
        });
        const lastAssistant = conversation?.messages
          .slice()
          .reverse()
          .find((item) => item.role === 'assistant');
        if (lastAssistant?.content.trim()) {
          options.onPartial?.(lastAssistant.content);
          return true;
        }
      }
    } catch {
      // Wait for reconnect / host availability.
    }
    await new Promise((r) => setTimeout(r, 1200));
  }

  try {
    const conversation = await getChatConversation({
      providerId: options.providerId,
      conversationId: options.conversationId,
    });
    const lastAssistant = conversation?.messages
      .slice()
      .reverse()
      .find((item) => item.role === 'assistant');
    if (lastAssistant?.content.trim()) {
      options.onPartial?.(lastAssistant.content);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Default Chat UI panel - talks only through the chat-runtime host capability.
 * Zero host-internal imports; any third-party chat-ui plugin can replace this.
 */
export function ChatPanel({
  variant = 'page',
  onMinimize,
  onClose,
}: AgentChatPanelProps = {}) {
  const isDock = variant === 'dock';
  const handleClose = onClose || onMinimize;

  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historySpaceFilter, setHistorySpaceFilter] = useState<'all' | 'current'>('all');
  const [historySurfaceFilter, setHistorySurfaceFilter] = useState<string>('all');
  const [showContextDetails, setShowContextDetails] = useState(false);
  const [selectionLock, setSelectionLock] = useState(false);
  const [frozenStreamText, setFrozenStreamText] = useState<string | null>(null);

  const [connection, setConnection] = useState<RuntimeConnectionState>(
    getRuntimeConnectionState(),
  );
  const [meta, setMeta] = useState<RuntimeStatusMeta>(getRuntimeStatusMeta());
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // True while this panel is sending. Its own stream updates messages directly.
  const sendingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const panelRootRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const transcriptRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const pointerSelectingRef = useRef(false);

  const [activeConversationId, setActiveConversationId] = useState(
    () => `conv_${Date.now().toString(36)}`,
  );

  const [chatSource, setChatSource] = useState<{
    document: { documentId?: string; title?: string; content?: string; documentType?: string } | null;
    selection: { text?: string; title?: string } | null;
  }>({ document: null, selection: null });

  useEffect(() => {
    void executeCommand<{
      document?: { documentId?: string; title?: string; content?: string; documentType?: string } | null;
      selection?: { text?: string; title?: string } | null;
    }>(CHAT_SOURCE_COMMAND_GET).then((res) => {
      if (res) {
        setChatSource({
          document: res.document ?? null,
          selection: res.selection ?? null,
        });
      }
    });
  }, []);

  usePluginEvent(
    CHAT_SOURCE_EVENT_CHANGED,
    (payload: Partial<ChatSourceSnapshot> | null) => {
      if (payload) {
        setChatSource({
          document: payload.document ?? null,
          selection: payload.selection ?? null,
        });
      }
    },
  );

  const document = chatSource.document;
  const selection = chatSource.selection;

  /**
   * Provenance for the conversation: which chat view owns it and which
   * document it is about. The host stamps this at creation so every surface
   * agrees, and the main chat can show it later.
   */
  const surfaceRef = useMemo(() => {
    const doc = chatSource.document;
    if (!doc?.documentId) {
      return { surfaceId: 'general', documentId: undefined as string | undefined };
    }
    try {
      const registry = getChatPanelRegistry();
      const registration =
        registry?.resolveRegistration?.({
          documentType: doc.documentType,
          documentId: doc.documentId,
        }) ?? null;
      return {
        surfaceId: registration?.id || 'general',
        documentId: doc.documentId,
      };
    } catch {
      return { surfaceId: 'general', documentId: doc.documentId };
    }
  }, [chatSource.document]);
  const clearSelection = useCallback(() => {
    void executeCommand(CHAT_SOURCE_COMMAND_CLEAR_SELECTION);
  }, []);
  const buildSource = useCallback(async (): Promise<AgentChatSource | undefined> => {
    const res = await executeCommand<AgentChatSource>(CHAT_SOURCE_COMMAND_GET_SOURCE);
    return res || undefined;
  }, []);

  const [activeSpace, setActiveSpace] = useState<Space | null>(null);
  const [spaces, setSpaces] = useState<Space[]>([]);

  const [provider, setProvider] = useState<LlmProviderSelection>({
    id: '',
    apiKey: '',
    model: '',
  });
  const [ModelUi, setModelUi] = useState<ComponentType<ChatModelUiPanelProps> | null>(
    null,
  );
  const [modelUiTitle, setModelUiTitle] = useState<string | null>(null);
  const [modelUiStamp, setModelUiStamp] = useState(0);
  const [llmVaultOk, setLlmVaultOk] = useState(true);
  const [embeddingsVaultOk, setEmbeddingsVaultOk] = useState(true);
  const [agentSdkId, setAgentSdkId] = useState('');
  const [toolSteps, setToolSteps] = useState(AGENT_TOOL_STEP_DEFAULT);
  const [agentSdks, setAgentSdks] = useState<AgentSdkInfo[]>([]);
  const [llmProviders, setLlmProviders] = useState<LlmChatProviderInfo[]>([]);
  const [assistant, setAssistant] = useState<{
    id: string;
    name: string;
    systemPrompt?: string;
  } | null>(null);
  const [generativeUi, setGenerativeUi] =
    useState<GenerativeUiHostCapability | null>(null);
  const activeConversationIdRef = useRef(activeConversationId);
  activeConversationIdRef.current = activeConversationId;
  // Stable bridge so submit_to_chat keeps working across re-renders /
  // conversation reloads without clearing the handler on every sendChatMessage identity change.
  const sendChatMessageRef = useRef<(text: string) => Promise<void>>(
    async () => undefined,
  );
  const [memory, setMemory] = useState<MemorySelection>(loadMemorySelection);
  const [webSearch, setWebSearch] = useState<WebSearchSelection>(
    loadWebSearchSelection,
  );
  const [chatStores, setChatStores] = useState<ChatStoreProviderInfo[]>([]);
  const [embeddingsProviders, setEmbeddingsProviders] = useState<
    EmbeddingsProviderInfo[]
  >([]);
  const [webSearchProviders, setWebSearchProviders] = useState<
    WebSearchProviderInfo[]
  >([]);
  const [vectorStores, setVectorStores] = useState<VectorStoreProviderInfo[]>(
    [],
  );
  const [conversations, setConversations] = useState<ChatConversationSummary[]>(
    [],
  );
  // Run state for every thread, from the host run store (unread, running).
  const [runStates, setRunStates] = useState<Record<string, ChatRunState>>({});
  // A pinned thread stays open when the active document changes.
  const [pinnedConversationId, setPinnedConversationId] = useState<string | null>(
    null,
  );

  const activeDocumentType = chatSource.document?.documentType;

  useEffect(() => {
    let cancelled = false;
    void executeCommand<
      Array<{
        id: string;
        name: string;
        systemPrompt?: string;
        documentTypes?: string[];
      }>
    >('readergo.assistant.list')
      .then((list) => {
        if (cancelled) return;
        const persona = selectPersona(list, activeDocumentType);
        setAssistant(
          persona
            ? {
                id: persona.id,
                name: persona.name,
                systemPrompt: persona.systemPrompt,
              }
            : null,
        );
      })
      .catch(() => {
        // Chat still sends when no persona is registered.
      });
    return () => {
      cancelled = true;
    };
  }, [activeDocumentType]);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    const attach = (cap: GenerativeUiHostCapability) => {
      setGenerativeUi(cap);
      unsubscribe?.();
      unsubscribe = cap.subscribePresentations((presentation) => {
        if (
          presentation.conversationId &&
          presentation.conversationId !== activeConversationIdRef.current
        ) {
          return;
        }
        setMessages((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i -= 1) {
            if (next[i]?.role === 'assistant') {
              next[i] = { ...next[i], uiSpec: presentation.spec };
              break;
            }
          }
          return next;
        });
      });
    };

    let cancelled = false;
    let attachedCap: GenerativeUiHostCapability | null = null;
    let timer: number | null = null;

    const tryAttach = async () => {
      if (cancelled || attachedCap) return;
      const cap = await getChatPluginContext().getCapability<GenerativeUiHostCapability>(
        GENERATIVE_UI_CAPABILITY_ID,
      );
      if (!cap || cancelled || attachedCap) return;
      attachedCap = cap;
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
      attach(cap);
    };

    void tryAttach();
    timer = window.setInterval(() => {
      void tryAttach();
    }, 250);

    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      // Chat submit handler is owned by the sendChatMessage bridge effect.
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    setProvider(loadLlmProviderSelection());
    setAgentSdkId(loadAgentSdkSelection());
    setToolSteps(loadAgentToolSteps());
    setMemory(loadMemorySelection());
  }, []);

  const updateWebSearch = useCallback((next: WebSearchSelection) => {
    setWebSearch(next);
    saveWebSearchSelection(next);
  }, []);

  const updateMemory = useCallback((next: MemorySelection) => {
    setMemory(next);
    saveMemorySelection(next);
  }, []);

  const selectedAgentId = agentSdks.some((sdk) => sdk.id === agentSdkId)
    ? agentSdkId
    : '';

  const updateProvider = useCallback((next: LlmProviderSelection) => {
    setProvider(next);
    saveLlmProviderSelection(next);
  }, []);

  // Fetch active space and full spaces list
  useEffect(() => {
    enableRuntimeAutoReconnect(true);
    const unsubState = onRuntimeConnectionState(setConnection);
    const unsubMeta = onRuntimeStatusMeta(setMeta);
    void ensureRuntimeConnection().then((state) => {
      if (state === 'error' || state === 'disconnected') {
        setError(
          getRuntimeStatusMeta().lastError ||
            'Runtime unavailable - waiting to reconnect…',
        );
      } else {
        setError(null);
      }
    });

    void executeCommand<Space>('readergo.spaces.getActive')
      .then((space) => setActiveSpace(space || null))
      .catch(() => setActiveSpace(null));
    void executeCommand<Space[]>('readergo.spaces.list')
      .then((list) => setSpaces(list || []))
      .catch(() => setSpaces([]));

    return () => {
      unsubState();
      unsubMeta();
    };
  }, []);

  usePluginEvent('space:active-changed', () => {
    void executeCommand<Space>('readergo.spaces.getActive')
      .then((space) => setActiveSpace(space || null))
      .catch(() => setActiveSpace(null));
    void executeCommand<Space[]>('readergo.spaces.list')
      .then((list) => setSpaces(list || []))
      .catch(() => setSpaces([]));
  });

  const spaceMap = useMemo(() => {
    const map = new Map<string, Space>();
    for (const s of spaces) {
      if (s?.id) map.set(s.id, s);
    }
    return map;
  }, [spaces]);

  const getSpaceName = useCallback(
    (spaceId?: string) => {
      if (!spaceId) return undefined;
      const found = spaceMap.get(spaceId);
      if (found?.name) return found.name;
      if (activeSpace?.id === spaceId && activeSpace.name) return activeSpace.name;
      return `Space (${spaceId.slice(0, 8)})`;
    },
    [spaceMap, activeSpace],
  );

  useEffect(() => {
    if (connection !== 'connected') return;
    void listAgentSdks()
      .then(setAgentSdks)
      .catch(() => setAgentSdks([]));
    void Promise.all([
      listChatStores().catch(() => [] as ChatStoreProviderInfo[]),
      listEmbeddingsProviders().catch(() => [] as EmbeddingsProviderInfo[]),
      listVectorStores().catch(() => [] as VectorStoreProviderInfo[]),
      listWebSearchProviders().catch(() => [] as WebSearchProviderInfo[]),
      listLlmChatProviders().catch(() => [] as LlmChatProviderInfo[]),
    ]).then(([stores, embeddings, vectors, searchProviders, llmChatProviders]) => {
      setChatStores(stores);
      setEmbeddingsProviders(embeddings);
      setVectorStores(vectors);
      setWebSearchProviders(searchProviders);
      setLlmProviders(llmChatProviders);
      const resolved = resolveMemorySelection({
        saved: loadMemorySelection(),
        chatStoreIds: stores.map((item) => item.id),
        embeddingsIds: embeddings.map((item) => item.id),
        vectorStoreIds: vectors.map((item) => item.id),
        hasLlmApiKey: false,
      });
      setMemory(resolved);
      saveMemorySelection(resolved);
      const resolvedSearch = resolveWebSearchSelection({
        saved: loadWebSearchSelection(),
        providerIds: searchProviders.map((item) => item.id),
      });
      setWebSearch(resolvedSearch);
      saveWebSearchSelection(resolvedSearch);
    });
  }, [connection]);

  const refreshConversations = useCallback(async () => {
    if (!memory.chatStoreId || connection !== 'connected') {
      setConversations([]);
      return;
    }
    try {
      const listed = await listChatConversations({
        providerId: memory.chatStoreId,
        limit: 50,
      });
      setConversations(listed);
    } catch {
      setConversations([]);
    }
  }, [memory.chatStoreId, connection]);

  useEffect(() => {
    void refreshConversations();
  }, [refreshConversations]);

  const openConversation = useCallback(
    async (id: string) => {
      if (!memory.chatStoreId) return;
      try {
        const conversation = await getChatConversation({
          providerId: memory.chatStoreId,
          conversationId: id,
        });
        if (!conversation) return;
        setActiveConversationId(conversation.id);
        // A pinned panel follows the thread the user chose.
        setPinnedConversationId((curr) => (curr ? conversation.id : null));
        const fallbackRunInfo: ChatRunInfo | undefined = conversation.agentSdkId
          ? {
              agentSdkId: conversation.agentSdkId,
              agentName: agentNameFor(conversation.agentSdkId, agentSdks),
            }
          : undefined;
        // Keep uiSpec and run details from durable message metadata.
        setMessages(
          messagesFromStore(conversation.messages, '', fallbackRunInfo).messages,
        );
        setError(null);
      } catch (err) {
        setError(errorText(err));
      }
    },
    [memory.chatStoreId, agentSdks],
  );

  const startNewConversation = useCallback(() => {
    const nextId = newThreadId();
    setActiveConversationId(nextId);
    setMessages([]);
    setError(null);
  }, []);

  const openConversationRef = useRef(openConversation);
  openConversationRef.current = openConversation;
  const startNewConversationRef = useRef(startNewConversation);
  startNewConversationRef.current = startNewConversation;

  // Run state for all threads: drives the running and unread markers.
  useEffect(() => {
    const merge = (state: ChatRunState) =>
      setRunStates((prev) => ({ ...prev, [state.conversationId]: state }));
    for (const state of listChatRunStates()) merge(state);
    return subscribeChatRuns(merge);
  }, []);

  // The open thread is the focused one, so finished runs there add no unread.
  useEffect(() => {
    setFocusedChatConversation(activeConversationId);
    return () => setFocusedChatConversation(null);
  }, [activeConversationId]);

  // Re-attach to a run already streaming in this thread (the panel was closed or
  // swapped while it ran). This panel's own sends are skipped: they update themselves.
  useEffect(() => {
    const onRun = (run: ChatRunState) => {
      if (run.conversationId !== activeConversationIdRef.current) return;
      if (sendingRef.current) return;
      if (run.phase === 'running') {
        setStreaming(true);
        setRunId(run.runId ?? null);
        if (run.partialText) {
          setMessages((prev) => withLastAssistantText(prev, run.partialText));
        }
        return;
      }
      setStreaming(false);
      setRunId(null);
      if (memory.chatStoreId) void openConversationRef.current(run.conversationId);
    };
    const current = getChatRunState(activeConversationIdRef.current);
    if (current?.phase === 'running') onRun(current);
    return subscribeChatRuns(onRun);
  }, [activeConversationId, memory.chatStoreId]);

  // Thread requests from chat.open { conversationId }. A requested thread is pinned.
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    void (async () => {
      const cap = await getChatPluginContext().getCapability<ChatUiCapability>(
        CHAT_UI_CAPABILITY_ID,
      );
      if (cancelled || !cap?.subscribeThreads) return;
      unsubscribe = cap.subscribeThreads((conversationId) => {
        setPinnedConversationId(conversationId);
        void openConversationRef.current(conversationId);
      });
    })();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  // Dock follows the active document: open its latest thread, or start one.
  // A pinned thread is not replaced.
  const followDocumentId = chatSource.document?.documentId;
  useEffect(() => {
    if (pinnedConversationId || !followDocumentId || !memory.chatStoreId) return;
    let cancelled = false;
    void (async () => {
      try {
        const listed = await listChatConversations({
          providerId: memory.chatStoreId,
          documentId: followDocumentId,
          limit: 20,
        });
        if (cancelled) return;
        const thread = pickDocumentThread(listed, followDocumentId);
        if (thread) {
          await openConversationRef.current(thread.id);
        } else {
          startNewConversationRef.current();
        }
      } catch {
        // Keep the current thread when the store is unavailable.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [followDocumentId, pinnedConversationId, memory.chatStoreId]);

  const handleDeleteConversation = useCallback(
    async (convId: string, event: React.MouseEvent) => {
      event.stopPropagation();
      if (!memory.chatStoreId) return;
      try {
        await deleteChatConversation({
          providerId: memory.chatStoreId,
          conversationId: convId,
        });
        if (activeConversationId === convId) {
          startNewConversation();
        }
        await refreshConversations();
      } catch (err) {
        setError(errorText(err));
      }
    },
    [memory.chatStoreId, activeConversationId, startNewConversation, refreshConversations],
  );

  useEffect(() => {
    if (streaming) return;
    if (connection === 'connected') {
      setError(null);
    } else if (connection === 'error' || connection === 'disconnected') {
      setError(
        meta.lastError ||
          (connection === 'disconnected'
            ? 'Runtime disconnected - reconnecting…'
            : 'Runtime connection error'),
      );
    }
  }, [connection, meta.lastError, streaming]);

  const lastMessageText = messages[messages.length - 1]?.text ?? '';

  // Auto-scroll only when the user is already at the bottom and not selecting.
  // lastMessageText covers live streaming and post-drop recovery updates.
  useEffect(() => {
    if (selectionLock || !stickToBottomRef.current) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [messages, lastMessageText, streaming, selectionLock]);

  // Grow the composer with the draft. Scroll only after ~40% of the panel height.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const panelHeight = panelRootRef.current?.clientHeight ?? 640;
    const cap = Math.max(120, Math.floor(panelHeight * 0.4));
    el.style.height = 'auto';
    const next = Math.min(el.scrollHeight, cap);
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > cap + 1 ? 'auto' : 'hidden';
  }, [input]);

  const unlockSelectionIfIdle = useCallback(() => {
    if (pointerSelectingRef.current) return;
    if (!selectionIsInside(transcriptRef.current)) {
      setSelectionLock(false);
      setFrozenStreamText(null);
    }
  }, []);

  const onTranscriptPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      releaseForeignEditables(event.currentTarget);
      pointerSelectingRef.current = true;
      const last = messages[messages.length - 1];
      setFrozenStreamText(
        streaming && last?.role === 'assistant' ? last.text : null,
      );
      setSelectionLock(true);
    },
    [messages, streaming],
  );

  const onTranscriptScroll = useCallback(() => {
    const el = transcriptRef.current;
    if (!el) return;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = gap < 56;
  }, []);

  const sendChatMessage = useCallback(
    async (messageText: string) => {
      const message = messageText.trim();
      if (!message || streaming) return;
      if (connection !== 'connected') {
        setError('Runtime not connected');
        return;
      }
      if (selectedAgentId && !provider.id) {
        setShowSettings(true);
        setError('Runtime is connected. Select a model provider in Chat settings.');
        return;
      }
      if (selectedAgentId && provider.id) {
        const ok = await pluginSecretAvailable(llmConfigPluginId(provider.id));
        if (!ok) {
          setShowSettings(true);
          setLlmVaultOk(false);
          setError(
            'Bind an API key on Local Runtime for this provider (pick shared or create new).',
          );
          return;
        }
        setLlmVaultOk(true);
      }
      const history = messages
        .filter(
          (item) =>
            (item.role === 'user' || item.role === 'assistant') && item.text.trim(),
        )
        .slice(-12)
        .map((item) => ({
          role: item.role as 'user' | 'assistant',
          content: item.text,
        }));
      const source = await buildSource();
      const spacePayload =
        activeSpace
          ? {
              id: activeSpace.id,
              name: activeSpace.name,
              type: activeSpace.type,
              access: isRuntimeFilesystemSpace(activeSpace)
                ? ('runtime' as const)
                : activeSpace.type === 'filesystem'
                  ? ('browser' as const)
                  : undefined,
            }
          : undefined;

      setInput('');
      setError(null);
      const sentAt = Date.now();
      const selectedAgentName = selectedAgentId
        ? agentNameFor(selectedAgentId, agentSdks)
        : undefined;
      const liveProviderName =
        selectedAgentId && provider.id
          ? llmProviders.find((item) => item.id === provider.id)?.name ||
            provider.id
          : undefined;
      const runInfo: ChatRunInfo = {
        agentSdkId: selectedAgentId || undefined,
        agentName: selectedAgentId
          ? selectedAgentName ?? selectedAgentId
          : 'No agent',
        providerId: selectedAgentId ? provider.id || undefined : undefined,
        providerName: liveProviderName,
        model:
          selectedAgentId && provider.id
            ? provider.model.trim() || undefined
            : undefined,
      };
      // Ignore present_ui cards from earlier turns when reloading from the store.
      const presentationWatermark =
        generativeUi?.getLastPresentation(activeConversationId)?.presentedAt ?? 0;
      setMessages((m) => [
        ...m,
        { id: `u_${sentAt}`, role: 'user', text: message, createdAt: sentAt, source },
        {
          id: `a_${sentAt}`,
          role: 'assistant',
          text: '',
          createdAt: sentAt,
          runInfo,
        },
      ]);
      sendingRef.current = true;
      setStreaming(true);
      const controller = new AbortController();
      abortRef.current = controller;

      let assistantText = '';
      let liveRunId: string | null = null;
      try {
        if (memory.chatStoreId) {
          try {
            const existing = await getChatConversation({
              providerId: memory.chatStoreId,
              conversationId: activeConversationId,
            });
            if (!existing) {
              let title = message.slice(0, 60).trim() || 'New chat';
              if (
                message.startsWith('Please provide a clear and concise summary') ||
                message.toLowerCase().includes('summar')
              ) {
                title = document?.title
                  ? `Summary: ${document.title}`
                  : 'Document Summary';
              } else if (message.startsWith('Extract all action items')) {
                title = document?.title
                  ? `Actions: ${document.title}`
                  : 'Action Items';
              } else if (
                message.startsWith('Based on this document, brainstorm')
              ) {
                title = document?.title
                  ? `Ideas: ${document.title}`
                  : 'Brainstorming';
              } else if (message.startsWith('Review this text for clarity')) {
                title = document?.title
                  ? `Review: ${document.title}`
                  : 'Document Review';
              }

              await createChatConversation({
                providerId: memory.chatStoreId,
                id: activeConversationId,
                title,
                spaceId: activeSpace?.id,
                agentSdkId: selectedAgentId || undefined,
                agentLabel: assistant?.name,
                surfaceId: surfaceRef.surfaceId,
                documentId: surfaceRef.documentId,
              });
              await refreshConversations();
            }
            await appendChatMessage({
              providerId: memory.chatStoreId,
              conversationId: activeConversationId,
              role: 'user',
              content: message,
            });
          } catch {
            // Chat send still runs when persistence fails.
          }
        }

        await sendAgentChat(
          {
            conversationId: activeConversationId,
            message,
            surfaceId: surfaceRef.surfaceId,
            documentId: surfaceRef.documentId,
            source,
            space: spacePayload,
            history,
            tools: listBrowserAgentToolSpecs(),
            agent: selectedAgentId ? { id: selectedAgentId } : undefined,
            // Persona only - agent SDK composes the final system prompt.
            // Catalog how-to goes on uiMechanics, never pre-merged here.
            assistant: assistant
              ? {
                  id: assistant.id,
                  name: assistant.name,
                  systemPrompt: assistant.systemPrompt,
                }
              : undefined,
            uiMechanics: generativeUi?.prompt() || undefined,
            maxToolSteps: clampAgentToolSteps(toolSteps),
            provider: provider.id
              ? {
                  id: provider.id,
                  model: provider.model.trim() || undefined,
                }
              : undefined,
            memory: {
              chatStoreId: memory.chatStoreId || undefined,
              embeddingsId: memory.embeddingsId || undefined,
              vectorStoreId: memory.vectorStoreId || undefined,
              embeddingsModel: memory.embeddingsModel || undefined,
            },
            webSearch: webSearch.providerId
              ? { providerId: webSearch.providerId }
              : undefined,
          },
          {
            signal: controller.signal,
            onChunk: (chunk: AgentChatChunk) => {
              liveRunId = chunk.runId;
              setRunId(chunk.runId);
              assistantText += chunk.text;
              setMessages((prev) => {
                const next = [...prev];
                const last = next[next.length - 1];
                if (last?.role === 'assistant') {
                  next[next.length - 1] = {
                    ...last,
                    text: last.text + chunk.text,
                    runInfo: last.runInfo
                      ? { ...last.runInfo, runId: chunk.runId }
                      : last.runInfo,
                  };
                }
                return next;
              });
            },
          },
        );

        // Host persists the assistant turn when chat-store is selected.
        // Reload so message ids match the durable store (no double-append).
        if (memory.chatStoreId) {
          try {
            const conversation = await getChatConversation({
              providerId: memory.chatStoreId,
              conversationId: activeConversationId,
            });
            if (conversation) {
              const applied = messagesFromStore(
                conversation.messages,
                assistantText,
                runInfo,
                'last',
              );
              assistantText = applied.assistantText;
              await attachUiSpecToLatestAssistant(
                applied.messages,
                generativeUi?.getLastPresentation(activeConversationId),
                {
                  providerId: memory.chatStoreId,
                  conversationId: activeConversationId,
                },
                presentationWatermark,
              );
              setMessages(applied.messages);
              if (!assistantText.trim()) {
                const status = await getAgentChatStatus({
                  conversationId: activeConversationId,
                }).catch(() => null);
                if (status?.partialText?.trim()) {
                  assistantText = status.partialText;
                  setMessages((prev) => {
                    const next = [...prev];
                    const last = [...next].reverse().find((item) => item.role === 'assistant');
                    if (last) last.text = status.partialText ?? last.text;
                    return next;
                  });
                }
              }
            }
            await refreshConversations();
            if (assistantText.trim()) {
              void indexChatTurn({
                memory,
                conversationId: activeConversationId,
                spaceId: activeSpace?.id,
                userText: message,
                assistantText,
              });
            }
          } catch {
            // Persistence reload failure does not fail the chat turn.
          }
        }
      } catch (err) {
        const msg = errorText(err);
        const code = (err as { code?: string })?.code;
        if (msg === 'CANCELLED' || code === 'CANCELLED') {
          // user cancelled
        } else {
          const transportLost =
            code === 'TRANSPORT_ERROR' ||
            /session disposed|disconnected during request|runtime connection closed|timed out after/i.test(
              msg,
            );
          if (transportLost && memory.chatStoreId) {
            setError('Connection dropped. The host is still working…');
            let terminalMessage: string | null = null;
            const recovered = await recoverDurableAssistantTurn({
              providerId: memory.chatStoreId,
              conversationId: activeConversationId,
              runId: liveRunId,
              onTerminal: (message) => {
                terminalMessage = message;
              },
              onPartial: (text) => {
                assistantText = text;
                setMessages((prev) => {
                  const next = [...prev];
                  const last = next[next.length - 1];
                  if (last?.role === 'assistant') {
                    next[next.length - 1] = { ...last, text };
                  }
                  return next;
                });
              },
            });
            if (recovered) {
              setError(null);
              try {
                const conversation = await getChatConversation({
                  providerId: memory.chatStoreId,
                  conversationId: activeConversationId,
                });
                if (conversation) {
                  const applied = messagesFromStore(
                    conversation.messages,
                    assistantText,
                    runInfo,
                    'last',
                  );
                  assistantText = applied.assistantText;
                  await attachUiSpecToLatestAssistant(
                    applied.messages,
                    generativeUi?.getLastPresentation(activeConversationId),
                    {
                      providerId: memory.chatStoreId,
                      conversationId: activeConversationId,
                    },
                    presentationWatermark,
                  );
                  setMessages(applied.messages);
                }
              } catch {
                // keep partial text already applied
              }
              await refreshConversations();
              if (assistantText.trim()) {
                void indexChatTurn({
                  memory,
                  conversationId: activeConversationId,
                  spaceId: activeSpace?.id,
                  userText: message,
                  assistantText,
                });
              }
            } else if (!terminalMessage) {
              setError(
                'Connection dropped mid-reply. Refresh the conversation or retry.',
              );
            }
          } else {
            // Host may have finished after the UI failed - reload before
            // dropping the empty placeholder so durable replies are not lost.
            let reloaded = false;
            if (memory.chatStoreId) {
              try {
                const conversation = await getChatConversation({
                  providerId: memory.chatStoreId,
                  conversationId: activeConversationId,
                });
                if (conversation?.messages?.length) {
                  const applied = messagesFromStore(
                    conversation.messages,
                    assistantText,
                    runInfo,
                    'last',
                  );
                  if (applied.assistantText.trim()) {
                    setMessages(applied.messages);
                    assistantText = applied.assistantText;
                    reloaded = true;
                    setError(null);
                  }
                }
              } catch {
                // Fall through to remove empty bubble + show error.
              }
            }
            if (!reloaded) {
              setMessages((prev) => {
                const last = prev[prev.length - 1];
                if (last?.role === 'assistant' && !last.text.trim()) {
                  return prev.slice(0, -1);
                }
                return prev;
              });
              setError(msg);
            }
          }
        }
      } finally {
        sendingRef.current = false;
        setStreaming(false);
        abortRef.current = null;
        setRunId(null);
      }
    },
    [
      streaming,
      connection,
      selectedAgentId,
      assistant,
      generativeUi,
      toolSteps,
      provider,
      llmProviders,
      messages,
      buildSource,
      activeSpace,
      memory,
      webSearch,
      activeConversationId,
      refreshConversations,
      document?.title,
      surfaceRef,
      agentSdks,
    ],
  );

  const onSend = useCallback(() => {
    void sendChatMessage(input);
  }, [input, sendChatMessage]);

  sendChatMessageRef.current = sendChatMessage;

  // json-render submit_to_chat -> same send path as the composer (no parallel bus).
  // Depends only on generativeUi so load/refresh/re-render does not drop the handler.
  useEffect(() => {
    if (!generativeUi) return;
    generativeUi.setChatSubmitHandler((text) => {
      void sendChatMessageRef.current(text);
    });
    return () => {
      generativeUi.setChatSubmitHandler(null);
    };
  }, [generativeUi]);

  const onCancel = useCallback(async () => {
    abortRef.current?.abort();
    if (runId) {
      try {
        await cancelAgentChat(runId);
      } catch {
        // ignore
      }
    }
  }, [runId]);

  const handleStarterClick = useCallback(
    (promptText: string) => {
      if (streaming || connection !== 'connected') {
        setInput(promptText);
        if (textareaRef.current) {
          textareaRef.current.focus();
        }
        return;
      }
      void sendChatMessage(promptText);
    },
    [streaming, connection, sendChatMessage],
  );

  const selectionPreview = useMemo(() => {
    if (!selection?.text) return null;
    return selection.text.length > 70
      ? `${selection.text.slice(0, 70)}…`
      : selection.text;
  }, [selection]);

  const documentWordCount = useMemo(() => {
    if (!document?.content) return 0;
    return document.content.trim().split(/\s+/).filter(Boolean).length;
  }, [document?.content]);

  const contextBudget = useMemo(
    () =>
      estimateContextBudget({
        documentContent: document?.content,
        selectionText: selection?.text,
        messages,
        draft: input,
      }),
    [document?.content, selection?.text, messages, input],
  );
  const contextUsageLabel = formatContextUsage(
    contextBudget.used,
    contextBudget.ratio,
  );
  const contextUsageHot = contextBudget.ratio >= 0.8;

  const browserTools = useMemo(() => {
    try {
      return listBrowserAgentToolSpecs();
    } catch {
      return [];
    }
  }, []);

  const selectedProviderName = useMemo(() => {
    if (!provider.id) return 'No provider';
    return llmProviders.find((item) => item.id === provider.id)?.name || provider.id;
  }, [llmProviders, provider.id]);

  const currentModelDisplayName = useMemo(() => {
    if (!provider.id) return 'No provider';
    if (!llmVaultOk) return 'Key not bound';
    const raw = provider.model.trim();
    return raw ? raw.split('/').pop() || raw : 'Provider default';
  }, [provider.id, provider.model, llmVaultOk]);

  // Active conversation information
  const activeConv = useMemo(() => {
    return conversations.find((c) => c.id === activeConversationId);
  }, [conversations, activeConversationId]);

  const activeRunInfo = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const item = messages[index];
      if (item?.role === 'assistant') return item.runInfo;
    }
    return undefined;
  }, [messages]);

  const activeConvTitle = useMemo(() => {
    if (activeConv?.title) return activeConv.title;
    if (messages.length > 0) return 'Current conversation';
    return 'New conversation';
  }, [activeConv, messages.length]);

  const activeConvSpaceName = useMemo(() => {
    const sId = activeConv?.spaceId || activeSpace?.id;
    return getSpaceName(sId);
  }, [activeConv?.spaceId, activeSpace?.id, getSpaceName]);

  const activeConvIsCurrentSpace = useMemo(() => {
    if (!activeConv?.spaceId || !activeSpace?.id) return false;
    return activeConv.spaceId === activeSpace.id;
  }, [activeConv?.spaceId, activeSpace?.id]);

  const surfaceOptions = useMemo(() => {
    const set = new Set<string>();
    for (const conv of conversations) set.add(conv.surfaceId || 'general');
    return [...set].sort();
  }, [conversations]);

  // Filtered conversations in History View
  const filteredConversations = useMemo(() => {
    let list = conversations;
    if (historySpaceFilter === 'current' && activeSpace?.id) {
      list = list.filter((c) => c.spaceId === activeSpace.id);
    }
    if (historySurfaceFilter !== 'all') {
      list = list.filter((c) => (c.surfaceId || 'general') === historySurfaceFilter);
    }
    if (historySearch.trim()) {
      const q = historySearch.toLowerCase().trim();
      list = list.filter((c) => {
        const titleMatch = (c.title || c.id).toLowerCase().includes(q);
        const spaceMatch = (getSpaceName(c.spaceId) || '').toLowerCase().includes(q);
        return titleMatch || spaceMatch;
      });
    }
    return list;
  }, [conversations, historySpaceFilter, historySurfaceFilter, activeSpace?.id, historySearch, getSpaceName]);

  const timelineGroups = useMemo(() => {
    return groupConversationsByDate(filteredConversations);
  }, [filteredConversations]);

  const recentConversations = useMemo(() => {
    return [...conversations]
      .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
      .slice(0, 5);
  }, [conversations]);

  useEffect(() => {
    if (!selectionLock) return;
    const onPointerUp = () => {
      pointerSelectingRef.current = false;
      window.setTimeout(unlockSelectionIfIdle, 0);
    };
    const onSelectionChange = () => {
      unlockSelectionIfIdle();
    };
    window.addEventListener('pointerup', onPointerUp);
    window.document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      window.removeEventListener('pointerup', onPointerUp);
      window.document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, [selectionLock, unlockSelectionIfIdle]);

  const lastMessage = messages[messages.length - 1];
  const selectedModel = provider.model.trim();
  const useModelUi = Boolean(ModelUi) && !showHistory;

  usePluginEvent<{ capabilityId?: string }>('capability:registered', (data) => {
    if (data?.capabilityId === CHAT_MODEL_UI_CAPABILITY_ID) {
      setModelUiStamp((value) => value + 1);
    }
  });
  usePluginEvent('plugin:activated', () => setModelUiStamp((value) => value + 1));

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cap = await getChatPluginContext().getCapability<ChatModelUiCapability>(
        CHAT_MODEL_UI_CAPABILITY_ID,
      );
      if (!cap || cancelled) {
        if (!cancelled) {
          setModelUi(null);
          setModelUiTitle(null);
        }
        return;
      }
      const registration = cap.resolveRegistration?.(selectedModel) ?? null;
      const Panel = registration?.Panel ?? cap.resolve(selectedModel);
      if (!cancelled) {
        setModelUi(() => Panel ?? null);
        setModelUiTitle(registration?.title ?? null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedModel, modelUiStamp]);

  return (
    <div
      ref={panelRootRef}
      data-agent-chat-root
      className={`relative flex h-full min-h-0 flex-col bg-background text-foreground ${
        isDock ? 'w-full' : 'min-h-[460px]'
      }`}
      onPointerDownCapture={(event) => {
        releaseForeignEditables(event.currentTarget);
      }}
    >
      {/* Top Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-border/60 bg-background/90 px-3.5 py-2.5 backdrop-blur-xs">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <AiMark className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-xs font-semibold tracking-tight text-foreground sm:text-sm">
                {assistant?.name || 'Assistant'}
              </h2>
              {/* Online/Offline status indicator */}
              <span
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                  connection === 'connected'
                    ? 'bg-emerald-500 shadow-xs shadow-emerald-500/50'
                    : connection === 'connecting'
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-red-500'
                }`}
                title={connection === 'connected' ? 'Runtime Online' : connection}
              />
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground truncate">
              <span className="truncate">
                {connection === 'connected' ? 'Online' : connection}
              </span>
              <span>·</span>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="truncate hover:text-foreground transition-colors max-w-[120px]"
                title={`Model: ${provider.model || 'None'}. Click to configure.`}
              >
                {selectedAgentId ? currentModelDisplayName : 'No agent'}
              </button>
            </div>
          </div>
        </div>

        {/* Action icons */}
        <div className="flex shrink-0 items-center gap-1">
          {memory.chatStoreId ? (
            <button
              type="button"
              onClick={() =>
                setPinnedConversationId((curr) =>
                  curr === activeConversationId ? null : activeConversationId,
                )
              }
              className={`rounded-lg p-1.5 transition-colors flex items-center gap-1 text-xs ${
                pinnedConversationId === activeConversationId
                  ? 'bg-primary text-primary-foreground font-medium'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
              title={
                pinnedConversationId === activeConversationId
                  ? 'Unpin: follow the open document'
                  : 'Pin this thread'
              }
              aria-label={
                pinnedConversationId === activeConversationId ? 'Unpin thread' : 'Pin thread'
              }
            >
              <Pin className="h-4 w-4" />
            </button>
          ) : null}
          {memory.chatStoreId ? (
            <button
              type="button"
              className={`rounded-lg p-1.5 transition-colors flex items-center gap-1 text-xs ${
                showHistory
                  ? 'bg-primary text-primary-foreground font-medium'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
              onClick={() => setShowHistory((curr) => !curr)}
              title="Chat history across spaces"
              aria-label="History"
            >
              <History className="h-4 w-4" />
              {conversations.length > 0 ? (
                <span className="text-[10px] font-medium hidden sm:inline">
                  {conversations.length}
                </span>
              ) : null}
            </button>
          ) : null}
          <button
            type="button"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            onClick={() => {
              startNewConversation();
              setShowHistory(false);
            }}
            title="Start new chat"
            aria-label="New chat"
          >
            <SquarePen className="h-4 w-4" />
          </button>
          <button
            type="button"
            className={`rounded-lg p-1.5 transition-colors ${
              showSettings
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
            onClick={() => setShowSettings(true)}
            title="Chat settings & local memory"
            aria-label="Settings"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          {handleClose ? (
            <button
              type="button"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              onClick={handleClose}
              title="Close chat panel"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      {useModelUi && ModelUi ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-border/50 bg-muted/20 px-3 py-1.5 text-[11px] text-muted-foreground">
            {modelUiTitle || 'Specialty'} UI for model{' '}
            <code className="font-mono text-foreground">{selectedModel}</code>
            . Change the model in settings to return to chat.
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <ModelUi
              model={selectedModel}
              variant={variant}
              onClose={handleClose}
            />
          </div>
        </div>
      ) : null}

      {/* Active Conversation Sub-bar (Clear, informative breadcrumb) */}
      {!useModelUi &&
      !showHistory &&
      memory.chatStoreId &&
      (conversations.length > 0 || messages.length > 0) ? (
        <div className="flex items-center justify-between border-b border-border/40 bg-muted/20 px-3 py-1.5 text-xs">
          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
            <MessageSquare className="h-3 w-3 shrink-0 text-primary" />
            <span
              className="truncate font-medium text-foreground text-[11px]"
              title={activeConvTitle}
            >
              {activeConvTitle}
            </span>
            <span
              className="shrink-0 rounded border border-border/50 bg-muted px-1.5 py-0.2 text-[9px] font-medium text-muted-foreground"
              title="Chat surface"
            >
              {titleFromPanelId(activeConv?.surfaceId || surfaceRef.surfaceId)}
            </span>
            <span
              className="shrink-0 rounded border border-border/50 bg-muted px-1.5 py-0.2 text-[9px] font-medium text-muted-foreground flex items-center gap-1"
              title="Agent SDK recorded when this conversation started"
            >
              <Bot className="h-2.5 w-2.5" />
              <span className="truncate max-w-[90px]">
                {activeRunInfo?.agentName ||
                  activeRunInfo?.agentSdkId ||
                  (activeConv?.agentSdkId
                    ? agentNameFor(activeConv.agentSdkId, agentSdks) ||
                      activeConv.agentSdkId
                    : 'Unknown agent')}
              </span>
            </span>
            {activeConvSpaceName ? (
              <span
                className={`shrink-0 rounded px-1.5 py-0.2 text-[9px] font-medium flex items-center gap-1 ${
                  activeConvIsCurrentSpace
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                    : 'bg-muted text-muted-foreground border border-border/50'
                }`}
                title={`Stored in space: ${activeConvSpaceName}${activeConvIsCurrentSpace ? ' (current)' : ''}`}
              >
                <Folder className="h-2.5 w-2.5" />
                <span className="truncate max-w-[90px]">{activeConvSpaceName}</span>
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="shrink-0 flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground hover:underline px-1 py-0.5 ml-2 transition-colors"
            title="View chat history across spaces"
          >
            <History className="h-3 w-3" />
            <span>History</span>
          </button>
        </div>
      ) : null}

      {/* Active Context Strip */}
      {!useModelUi && !showHistory ? (
        <div className="flex items-center justify-between gap-1.5 border-b border-border/50 bg-muted/20 px-3 py-1.5 text-xs">
          <div className="flex min-w-0 items-center gap-1.5 flex-wrap overflow-hidden">
            {document ? (
              <div
                className="flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground max-w-[170px] truncate"
                title={document.title || 'Untitled doc'}
              >
                <FileText className="h-3 w-3 shrink-0 text-primary" />
                <span className="truncate">{document.title || 'Untitled Note'}</span>
                {documentWordCount > 0 ? (
                  <span className="opacity-60 text-[10px] shrink-0">
                    · {documentWordCount.toLocaleString()}w
                  </span>
                ) : null}
              </div>
            ) : null}
            {selection?.text ? (
              <div className="flex items-center gap-1 rounded-md bg-primary/10 border border-primary/20 px-2 py-0.5 text-[11px] font-medium text-primary max-w-[190px]">
                <Scissors className="h-3 w-3 shrink-0" />
                <span className="truncate">&quot;{selectionPreview}&quot;</span>
                <button
                  type="button"
                  onClick={() => clearSelection()}
                  className="ml-0.5 hover:text-foreground text-primary/70"
                  title="Clear selection"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : null}
            {activeSpace ? (
              <div className="hidden sm:flex items-center gap-1 rounded-md bg-muted/60 px-2 py-0.5 text-[11px] text-muted-foreground">
                <Folder className="h-3 w-3 shrink-0" />
                <span className="truncate max-w-[90px]">{activeSpace.name}</span>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setShowContextDetails((prev) => !prev)}
            className={`flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[11px] transition-colors hover:bg-muted ${
              contextUsageHot
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground hover:text-foreground'
            }`}
            aria-expanded={showContextDetails}
            title={`Estimated content budget ${Math.round(contextBudget.ratio * 100)}% (${contextBudget.used.toLocaleString()} of ${contextBudget.budget.toLocaleString()} chars)`}
          >
            <Info className="h-3 w-3" />
            <span>Context</span>
            <span className="tabular-nums">· {contextUsageLabel}</span>
            {showContextDetails ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>
      ) : null}

      {/* Expandable Active Context Inspector */}
      {!useModelUi && !showHistory && showContextDetails ? (
        <div className="border-b border-border bg-card/80 p-3.5 text-xs space-y-3 animate-in fade-in slide-in-from-top-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <BrainCircuit className="h-3.5 w-3.5 text-primary" />
              <span>Active Prompt & Memory Context</span>
            </div>
            <button
              type="button"
              className="text-[11px] text-muted-foreground hover:text-foreground hover:underline"
              onClick={() => setShowContextDetails(false)}
            >
              Hide
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground leading-normal">
            Estimated usage of the content budget sent with the next turn. Not a model token count.
          </p>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-foreground">Content budget</span>
              <span
                className={
                  contextUsageHot
                    ? 'text-amber-600 dark:text-amber-400 tabular-nums'
                    : 'text-muted-foreground tabular-nums'
                }
              >
                {Math.round(contextBudget.ratio * 100)}% ·{' '}
                {contextBudget.used.toLocaleString()} /{' '}
                {contextBudget.budget.toLocaleString()} chars
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full ${
                  contextBudget.ratio >= 0.95
                    ? 'bg-destructive'
                    : contextUsageHot
                      ? 'bg-amber-500'
                      : 'bg-primary'
                }`}
                style={{ width: `${Math.max(2, Math.round(contextBudget.ratio * 100))}%` }}
              />
            </div>
            <p className="text-[10px] text-muted-foreground tabular-nums">
              doc {contextBudget.doc.toLocaleString()} · history{' '}
              {contextBudget.history.toLocaleString()} · draft{' '}
              {contextBudget.draft.toLocaleString()} · selection{' '}
              {contextBudget.selection.toLocaleString()}
            </p>
          </div>

          {/* Document Context */}
          <div className="rounded-lg border border-border/70 bg-background/80 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-foreground flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-primary" />
                {document ? document.title || 'Untitled Note' : 'No document open'}
              </span>
              {document?.content ? (
                <span className="text-muted-foreground text-[10px]">
                  {documentWordCount.toLocaleString()} words · {document.content.length.toLocaleString()} chars
                </span>
              ) : null}
            </div>
            {document?.content ? (
              <div className="text-[11px] font-mono text-muted-foreground/90 line-clamp-3 bg-muted/40 p-1.5 rounded border border-border/40">
                {document.content.slice(0, 240)}…
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground italic">
                Open any note in your editor to inject its content into this conversation.
              </p>
            )}
          </div>

          {/* Selection Context */}
          {selection?.text ? (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-2.5 space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-primary flex items-center gap-1.5">
                  <Scissors className="h-3.5 w-3.5" />
                  Active Selection ({selection.text.length} chars)
                </span>
                <button
                  type="button"
                  className="text-[10px] text-muted-foreground hover:text-foreground underline"
                  onClick={() => clearSelection()}
                >
                  Clear selection
                </button>
              </div>
              <div className="text-[11px] font-mono text-foreground/90 line-clamp-2 bg-background/70 p-1.5 rounded border border-primary/20">
                &quot;{selection.text}&quot;
              </div>
            </div>
          ) : null}

          {/* Space & Tools Grid */}
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg border border-border/70 bg-background/80 p-2 space-y-0.5">
              <span className="font-medium text-foreground flex items-center gap-1">
                <Folder className="h-3 w-3 text-muted-foreground" />
                Workspace
              </span>
              <div className="text-muted-foreground text-[10px] truncate">
                {activeSpace
                  ? `${activeSpace.name} (${activeSpace.type}${isRuntimeFilesystemSpace(activeSpace) ? ' · runtime' : ''})`
                  : 'Default Space'}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/80 p-2 space-y-0.5">
              <span className="font-medium text-foreground flex items-center gap-1">
                <Cpu className="h-3 w-3 text-muted-foreground" />
                Agent Tools
              </span>
              <div
                className="text-muted-foreground text-[10px] truncate"
                title={browserTools.map((t) => t.name).join(', ')}
              >
                {browserTools.length} tools registered
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Error Notice */}
      {error ? (
        <div className="flex items-center justify-between border-b border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400">
          <span className="truncate pr-2">{error}</span>
          <button
            type="button"
            className="shrink-0 font-medium underline hover:opacity-80"
            onClick={() => {
              setError(null);
              enableRuntimeAutoReconnect(true);
              void ensureRuntimeConnection();
            }}
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* Main Conversation Stream View */}
      {!useModelUi && !showHistory ? (
        <>
          <div
            ref={transcriptRef}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 select-text"
            onPointerDown={onTranscriptPointerDown}
            onScroll={onTranscriptScroll}
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-4 text-center my-auto space-y-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 border border-primary/20 text-primary shadow-xs">
                  <AiMark className="h-6 w-6" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <h3 className="text-sm font-semibold text-foreground">
                    {assistant?.name || 'Assistant'}
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {document
                      ? `Ready to assist with "${document.title || 'Untitled Note'}". How can I help?`
                      : 'Ask anything, explore ideas, or open a note to start exploring together.'}
                  </p>
                  <p className="text-[11px] text-muted-foreground/80">
                    Uses your configured LLM
                  </p>
                </div>
                {recentConversations.length > 0 ? (
                  <div className="w-full max-w-sm space-y-2 text-left pt-1">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Recent
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowHistory(true)}
                        className="text-[10px] text-muted-foreground hover:text-foreground hover:underline"
                      >
                        View all
                      </button>
                    </div>
                    <div className="space-y-1">
                      {recentConversations.map((conv) => {
                        const stamp = conv.updatedAt || conv.createdAt;
                        return (
                          <button
                            key={conv.id}
                            type="button"
                            onClick={() => {
                              void openConversation(conv.id);
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-xl border border-border/70 bg-card/70 px-2.5 py-2 text-left transition-colors hover:bg-muted/60 hover:border-border"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-medium text-foreground">
                                {conv.title || conv.id}
                              </div>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                {getSpaceName(conv.spaceId) ? (
                                  <span className="truncate max-w-[120px]">
                                    {getSpaceName(conv.spaceId)}
                                  </span>
                                ) : null}
                                {conv.messageCount ? (
                                  <span>
                                    · {conv.messageCount} msg
                                    {conv.messageCount === 1 ? '' : 's'}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            <span
                              className="shrink-0 text-[10px] text-muted-foreground/80"
                              title={stamp ? formatAbsoluteTime(stamp) : undefined}
                            >
                              {formatRelativeTime(stamp)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-sm pt-2">
                  {PROMPT_STARTERS.map((starter) => (
                    <button
                      key={starter.title}
                      type="button"
                      onClick={() => handleStarterClick(starter.prompt)}
                      className="flex flex-col items-start p-2.5 rounded-xl border border-border/80 bg-card hover:bg-muted/60 hover:border-border text-left transition-all duration-150 group shadow-xs"
                    >
                      <span className="text-base mb-1">{starter.icon}</span>
                      <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                        {starter.title}
                      </span>
                      <span className="text-[10px] text-muted-foreground line-clamp-1 mt-0.5">
                        {starter.prompt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isLiveAssistant =
                  streaming &&
                  lastMessage?.id === m.id &&
                  m.role === 'assistant';
                const displayText =
                  isLiveAssistant && frozenStreamText != null
                    ? frozenStreamText
                    : m.text;
                return (
                  <ChatMessageBubble
                    key={m.id}
                    role={m.role}
                    text={displayText}
                    createdAt={m.createdAt}
                    hasSourceSelection={!!m.source?.selection?.text}
                    isStreamingPlaceholder={isLiveAssistant && !displayText.trim()}
                    uiSpec={m.uiSpec}
                    runInfo={m.runInfo}
                    generativeUi={generativeUi}
                  />
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="shrink-0 border-t border-border/60 bg-background/95 p-3 backdrop-blur-xs space-y-2">
            {selection?.text ? (
              <div className="flex items-center justify-between rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs text-primary">
                <div className="flex items-center gap-1.5 truncate">
                  <Scissors className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    Selection attached: &quot;{selectionPreview}&quot;
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => clearSelection()}
                  className="ml-2 hover:text-foreground text-primary/70 shrink-0"
                  title="Detach selection"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                className="min-h-[42px] flex-1 resize-none overflow-hidden rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-relaxed placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    onSend();
                  }
                }}
                placeholder={
                  selection
                    ? 'Ask about this highlighted text…'
                    : document
                      ? `Ask about "${document.title || 'this note'}"…`
                      : `Message ${assistant?.name || 'Assistant'}…`
                }
                disabled={streaming || connection !== 'connected'}
                rows={1}
              />
              {streaming ? (
                <button
                  type="button"
                  className="flex shrink-0 items-center gap-1.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive hover:bg-destructive/20 transition-colors"
                  onClick={() => void onCancel()}
                  title="Stop response generation"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="flex shrink-0 items-center justify-center rounded-xl bg-primary p-2.5 text-primary-foreground shadow-xs hover:opacity-90 disabled:opacity-30 disabled:pointer-events-none transition-all"
                  onClick={onSend}
                  disabled={!input.trim() || connection !== 'connected'}
                  title="Send message (Enter)"
                >
                  <Send className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="px-1 text-[10px] text-muted-foreground/70">
              Enter to send · Shift+Enter for newline
            </p>
          </div>
        </>
      ) : (
        /* Full Chat History Drawer View */
        <div className="flex-1 flex flex-col min-h-0 bg-background animate-in fade-in slide-in-from-right-2 duration-150">
          {/* History Drawer Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-border/80 px-3.5 py-2.5 bg-background/95">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <History className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-foreground tracking-tight sm:text-sm">
                  Chat History
                </h3>
                <p className="text-[10px] text-muted-foreground">
                  {conversations.length} conversation{conversations.length === 1 ? '' : 's'} across spaces
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  startNewConversation();
                  setShowHistory(false);
                }}
                className="flex items-center gap-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary px-2.5 py-1 text-xs font-medium transition-colors"
                title="Start new conversation"
              >
                <SquarePen className="h-3.5 w-3.5" />
                <span>New Chat</span>
              </button>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                title="Return to conversation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search & Space Filter Bar */}
          <div className="shrink-0 p-3 border-b border-border/60 bg-muted/10 space-y-2">
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search conversations by title or space..."
                className="w-full rounded-lg border border-border bg-background pl-8 pr-8 py-1.5 text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {historySearch ? (
                <button
                  type="button"
                  onClick={() => setHistorySearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : null}
            </div>

            {/* Filter Tabs by Space */}
            {activeSpace ? (
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setHistorySpaceFilter('all')}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium transition-colors border ${
                    historySpaceFilter === 'all'
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-muted/40 text-muted-foreground border-border hover:bg-muted hover:text-foreground'
                  }`}
                >
                  All Spaces ({conversations.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistorySpaceFilter('current')}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium transition-colors border flex items-center gap-1 ${
                    historySpaceFilter === 'current'
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-muted/40 text-muted-foreground border-border hover:bg-muted hover:text-foreground'
                  }`}
                >
                  <Folder className="h-2.5 w-2.5" />
                  <span className="truncate max-w-[120px]">{activeSpace.name}</span>
                  <span>
                    ({conversations.filter((c) => c.spaceId === activeSpace.id).length})
                  </span>
                </button>
              </div>
            ) : null}

            {/* Filter Tabs by Surface (General, Chess, Tutor, ...) */}
            {surfaceOptions.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setHistorySurfaceFilter('all')}
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                    historySurfaceFilter === 'all'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  All surfaces
                </button>
                {surfaceOptions.map((surface) => (
                  <button
                    key={surface}
                    type="button"
                    onClick={() => setHistorySurfaceFilter(surface)}
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                      historySurfaceFilter === surface
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    {titleFromPanelId(surface)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Timeline Grouped List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {filteredConversations.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground space-y-2 my-auto">
                <MessageSquare className="h-8 w-8 stroke-[1.5] opacity-40" />
                <p className="text-xs font-medium text-foreground">
                  {historySearch ? 'No matching conversations' : 'No conversations yet'}
                </p>
                <p className="text-[11px] max-w-xs text-muted-foreground">
                  {historySearch
                    ? `No chats matched "${historySearch}". Try another query.`
                    : `Your conversations with ${assistant?.name || 'Assistant'} will appear here.`}
                </p>
              </div>
            ) : (
              timelineGroups.map((group) => (
                <div key={group.label} className="space-y-1.5">
                  <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </div>
                  <div className="space-y-1.5">
                    {group.items.map((conv) => {
                      const isActive = conv.id === activeConversationId;
                      const spaceName = getSpaceName(conv.spaceId);
                      const isCurrentSpace =
                        Boolean(activeSpace?.id && conv.spaceId === activeSpace.id);

                      return (
                        <div
                          key={conv.id}
                          onClick={() => {
                            void openConversation(conv.id);
                            setShowHistory(false);
                          }}
                          className={`group relative flex flex-col gap-1.5 rounded-xl border p-2.5 cursor-pointer transition-all duration-150 ${
                            isActive
                              ? 'border-primary/60 bg-primary/5 shadow-xs ring-1 ring-primary/20'
                              : 'border-border/70 bg-card/60 hover:bg-muted/60 hover:border-border'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <h4
                                  className={`text-xs font-medium line-clamp-1 ${
                                    isActive
                                      ? 'text-primary font-semibold'
                                      : 'text-foreground group-hover:text-primary transition-colors'
                                  }`}
                                >
                                  {conv.title || conv.id}
                                </h4>
                                {isActive ? (
                                  <span className="shrink-0 rounded-full bg-primary/20 text-primary px-1.5 py-0.2 text-[9px] font-medium">
                                    Active
                                  </span>
                                ) : null}
                                {runStates[conv.id]?.phase === 'running' ? (
                                  <span className="shrink-0 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.2 text-[9px] font-medium">
                                    Running
                                  </span>
                                ) : null}
                                {(runStates[conv.id]?.unread ?? 0) > 0 ? (
                                  <span className="shrink-0 rounded-full bg-primary text-primary-foreground px-1.5 py-0.2 text-[9px] font-medium">
                                    {runStates[conv.id]?.unread} new
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => void handleDeleteConversation(conv.id, e)}
                              className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded transition-all shrink-0"
                              title="Delete conversation"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {/* Metadata strip: Space tag & Relative timestamp */}
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className="flex items-center gap-1 rounded border border-border/40 bg-muted/60 px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground"
                                title="Chat surface"
                              >
                                <MessageSquare className="h-2.5 w-2.5 shrink-0" />
                                <span className="truncate max-w-[90px]">
                                  {titleFromPanelId(conv.surfaceId || 'general')}
                                </span>
                              </span>
                              <span
                                className="flex items-center gap-1 rounded border border-border/40 bg-muted/60 px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground"
                                title="Agent SDK recorded when this conversation started"
                              >
                                <Bot className="h-2.5 w-2.5 shrink-0" />
                                <span className="truncate max-w-[90px]">
                                  {conv.agentSdkId
                                    ? agentNameFor(conv.agentSdkId, agentSdks) || conv.agentSdkId
                                    : 'Unknown agent'}
                                </span>
                              </span>
                              {spaceName ? (
                                <span
                                  className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-medium ${
                                    isCurrentSpace
                                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                      : 'bg-muted text-muted-foreground border border-border/50'
                                  }`}
                                  title={`Stored in space: ${spaceName}`}
                                >
                                  <Folder className="h-2.5 w-2.5 shrink-0" />
                                  <span className="truncate max-w-[110px]">{spaceName}</span>
                                  {isCurrentSpace ? (
                                    <span className="opacity-70 text-[8px]">(current)</span>
                                  ) : null}
                                </span>
                              ) : (
                                <span className="text-[9px] opacity-60">Global</span>
                              )}
                              {conv.messageCount ? (
                                <span>· {conv.messageCount} msg{conv.messageCount === 1 ? '' : 's'}</span>
                              ) : null}
                            </div>

                            <span
                              className="shrink-0 text-[10px] opacity-70"
                              title={formatAbsoluteTime(conv.updatedAt || conv.createdAt)}
                            >
                              {formatRelativeTime(conv.updatedAt || conv.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Setup Overlay Dialog */}
      {showSettings ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-dialog-title"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="relative flex flex-col w-full max-w-xl max-h-[88vh] rounded-2xl border border-border bg-background shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-border/80 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <SlidersHorizontal className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="settings-dialog-title"
                    className="text-base font-semibold text-foreground tracking-tight"
                  >
                    {assistant?.name || 'Assistant'} Settings
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Configure intelligence models, API keys, and local memory storage
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                onClick={() => setShowSettings(false)}
                aria-label="Close settings"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs sm:text-sm">
              {/* Section 1: AI Model & Agent SDK */}
              <div className="space-y-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Intelligence Engine & Model
                </h4>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    Agent SDK Orchestrator
                  </label>
                  <select
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    value={selectedAgentId}
                    onChange={(event) => {
                      const id = event.target.value;
                      setAgentSdkId(id);
                      saveAgentSdkSelection(id);
                    }}
                  >
                    <option value="">None (Stub reply)</option>
                    {agentSdks.map((sdk) => (
                      <option key={sdk.id} value={sdk.id}>
                        {sdk.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-muted-foreground">
                    Runs the agentic loop, multi-turn reasoning, and browser tool execution.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground" htmlFor="agent-tool-steps">
                    Tool steps
                  </label>
                  <input
                    id="agent-tool-steps"
                    type="number"
                    min={AGENT_TOOL_STEP_MIN}
                    max={AGENT_TOOL_STEP_MAX}
                    step={1}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    value={toolSteps}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      if (Number.isFinite(next)) setToolSteps(next);
                    }}
                    onBlur={() => {
                      const next = clampAgentToolSteps(toolSteps);
                      setToolSteps(next);
                      saveAgentToolSteps(next);
                    }}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {AGENT_TOOL_STEP_MIN}-{AGENT_TOOL_STEP_MAX}. Each model turn counts as one step. The agent stops at this number and says so. The next message uses the new value.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    Model Provider
                  </label>
                  <select
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    value={provider.id}
                    onChange={(event) => {
                      const id = event.target.value;
                      updateProvider({
                        ...provider,
                        id,
                      });
                    }}
                  >
                    <option value="">None</option>
                    {llmProviders.length > 0 ? (
                      llmProviders.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.name}
                        </option>
                      ))
                    ) : provider.id ? (
                      <option value={provider.id}>{provider.id}</option>
                    ) : null}
                  </select>
                </div>

                {provider.id ? (
                  <div className="space-y-3.5 rounded-xl border border-border/80 bg-muted/30 p-4">
                    <VaultSlotBinder
                      pluginId={llmConfigPluginId(provider.id)}
                      alsoBindPluginIds={
                        provider.id === OPENROUTER_EMBEDDINGS_ID
                          ? [embeddingsConfigPluginId(OPENROUTER_EMBEDDINGS_ID)]
                          : []
                      }
                      title={`${selectedProviderName} API key`}
                      description="Keys stay on Local Runtime. Pick a shared credential or create one - Chat will not store or send the value."
                      onAvailabilityChange={setLlmVaultOk}
                    />

                    <div className="space-y-2">
                      <label className="text-xs font-medium text-foreground">
                        Model ID
                      </label>
                      <input
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                        value={provider.model}
                        onChange={(event) =>
                          updateProvider({ ...provider, apiKey: '', model: event.target.value })
                        }
                        placeholder="Provider default"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Section 2: Local Memory & Storage Architecture (What Runtime Stores) */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <BrainCircuit className="h-4 w-4 text-primary" />
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Local-First Architecture & Memory
                  </h4>
                </div>

                {/* Explanatory cards explaining what runtime stores */}
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    ReaderGo is 100% privacy-first. The background daemon running on your device securely manages your memory layers directly on your machine:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div className="rounded-lg border border-border/70 bg-background/90 p-3 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-medium text-foreground">
                        <Database className="h-3.5 w-3.5 text-blue-500" />
                        <span>SQLite Chat Store</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-normal">
                        Persists full chat transcripts, turn history, and sessions in local SQLite (<code className="text-[10px]">~/.readergo/&lt;env&gt;/agent/</code>).
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-background/90 p-3 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-medium text-foreground">
                        <Cpu className="h-3.5 w-3.5 text-amber-500" />
                        <span>Embeddings</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-normal">
                        Converts notes and dialogue into semantic vector representations for similarity recall.
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-background/90 p-3 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-medium text-foreground">
                        <HardDrive className="h-3.5 w-3.5 text-emerald-500" />
                        <span>LanceDB Vector DB</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-normal">
                        Embedded local vector store (<code className="text-[10px]">~/.readergo/&lt;env&gt;/agent/vectors/</code>) for instant semantic recall across sessions.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Chat Store selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    Chat Store Provider (History)
                  </label>
                  <select
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    value={memory.chatStoreId}
                    onChange={(event) =>
                      updateMemory({ ...memory, chatStoreId: event.target.value })
                    }
                  >
                    <option value="">None (Memory disabled)</option>
                    {chatStores.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.name} ({store.id})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Embeddings Provider selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    Embeddings Provider
                  </label>
                  <select
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    value={memory.embeddingsId}
                    onChange={(event) =>
                      updateMemory({ ...memory, embeddingsId: event.target.value })
                    }
                  >
                    <option value="">None</option>
                    {embeddingsProviders.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.id})
                      </option>
                    ))}
                  </select>
                </div>

                {memory.embeddingsId === OPENROUTER_EMBEDDINGS_ID ? (
                  <VaultSlotBinder
                    pluginId={embeddingsConfigPluginId(OPENROUTER_EMBEDDINGS_ID)}
                    alsoBindPluginIds={[llmConfigPluginId('openrouter')]}
                    title="OpenRouter embeddings API key"
                    description="Same shared vault as the model provider. Bind once - indexing and Related Notes resolve on Local Runtime."
                    onAvailabilityChange={setEmbeddingsVaultOk}
                  />
                ) : null}

                {memory.embeddingsId && memory.embeddingsId !== LOCAL_EMBEDDINGS_ID ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">
                      Embeddings Model ID
                    </label>
                    <input
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                      value={memory.embeddingsModel || DEFAULT_EMBEDDINGS_MODEL}
                      onChange={(event) =>
                        updateMemory({
                          ...memory,
                          embeddingsModel: event.target.value,
                        })
                      }
                    />
                  </div>
                ) : null}

                {/* Vector Store selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    Vector Store Database
                  </label>
                  <select
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    value={memory.vectorStoreId}
                    onChange={(event) =>
                      updateMemory({
                        ...memory,
                        vectorStoreId: event.target.value,
                      })
                    }
                  >
                    <option value="">None</option>
                    {vectorStores.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.name} ({store.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    Web Search Provider
                  </label>
                  <select
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    value={webSearch.providerId}
                    onChange={(event) =>
                      updateWebSearch({ providerId: event.target.value })
                    }
                  >
                    <option value="">None (web_search disabled)</option>
                    {webSearchProviders.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.id})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-muted-foreground">
                    Lets the agent call web_search for public web results. Install a
                    web-search provider plugin (for example DuckDuckGo) in the runtime.
                  </p>
                </div>
              </div>

              {/* Section 3: Runtime Daemon Host */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Runtime Host Daemon
                </h4>
                <div className="rounded-xl border border-border/80 bg-muted/30 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Status:</span>
                    <span className="flex items-center gap-1.5 font-medium text-foreground">
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          connection === 'connected'
                            ? 'bg-emerald-500'
                            : connection === 'connecting'
                              ? 'bg-amber-500'
                              : 'bg-red-500'
                        }`}
                      />
                      {connection}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Endpoint:</span>
                    <span className="font-mono text-[11px] text-foreground truncate max-w-[240px]">
                      {meta.endpoint?.wsUrl || 'Not connected'}
                    </span>
                  </div>
                  {meta.runtimeVersion ? (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Version:</span>
                      <span className="font-mono text-[11px] text-foreground">
                        {meta.runtimeVersion}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted transition-colors"
                      onClick={() => {
                        enableRuntimeAutoReconnect(true);
                        void ensureRuntimeConnection();
                      }}
                    >
                      Reconnect
                    </button>
                    <button
                      type="button"
                      className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                      onClick={() => disconnectRuntimeHost()}
                    >
                      Disconnect
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 4: Stored Conversations Management */}
              {memory.chatStoreId && conversations.length > 0 ? (
                <div className="space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Stored Conversations ({conversations.length})
                  </h4>
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-border/80 bg-muted/20 divide-y divide-border/60">
                    {conversations.map((conv) => {
                      const spaceName = getSpaceName(conv.spaceId);
                      const isCurrentSpace = Boolean(
                        activeSpace?.id && conv.spaceId === activeSpace.id,
                      );

                      return (
                        <div
                          key={conv.id}
                          className={`flex items-center justify-between p-2.5 hover:bg-muted/50 transition-colors ${
                            conv.id === activeConversationId ? 'bg-muted/70' : ''
                          }`}
                        >
                          <button
                            type="button"
                            className="min-w-0 flex-1 text-left"
                            onClick={() => {
                              void openConversation(conv.id);
                              setShowSettings(false);
                            }}
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-medium text-foreground text-xs">
                                {conv.title || conv.id}
                              </span>
                              {spaceName ? (
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.2 text-[9px] font-medium flex items-center gap-1 ${
                                    isCurrentSpace
                                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                      : 'bg-muted text-muted-foreground border border-border/50'
                                  }`}
                                >
                                  <Folder className="h-2 w-2" />
                                  <span className="truncate max-w-[80px]">
                                    {spaceName}
                                  </span>
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[10px] text-muted-foreground flex items-center gap-2 mt-0.5">
                              <span className="font-mono">{conv.id}</span>
                              <span>·</span>
                              <span>
                                {conv.agentSdkId
                                  ? agentNameFor(conv.agentSdkId, agentSdks) || conv.agentSdkId
                                  : 'Unknown agent'}
                              </span>
                              <span>·</span>
                              <span
                                title={formatAbsoluteTime(
                                  conv.updatedAt || conv.createdAt,
                                )}
                              >
                                {formatRelativeTime(
                                  conv.updatedAt || conv.createdAt,
                                )}
                              </span>
                            </div>
                          </button>
                          <button
                            type="button"
                            className="rounded p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors ml-2"
                            onClick={(e) => void handleDeleteConversation(conv.id, e)}
                            title="Delete conversation"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="flex shrink-0 items-center justify-end border-t border-border/80 px-6 py-3.5 bg-muted/20">
              <button
                type="button"
                className="rounded-xl bg-primary px-5 py-2 text-xs sm:text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity"
                onClick={() => setShowSettings(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

async function indexChatTurn(input: {
  memory: MemorySelection;
  conversationId: string;
  spaceId?: string;
  userText: string;
  assistantText: string;
}): Promise<void> {
  const { memory } = input;
  if (!memory.embeddingsId || !memory.vectorStoreId) return;
  // OpenRouter (and other secret providers) resolve keys via plugin-config.
  const text = `User: ${input.userText}\nAssistant: ${input.assistantText}`.slice(
    0,
    8_000,
  );
  try {
    const embedded = await embedTexts({
      providerId: memory.embeddingsId,
      texts: [text],
      model: memory.embeddingsModel || DEFAULT_EMBEDDINGS_MODEL,
    });
    const vector = embedded.vectors[0];
    if (!vector?.length) return;
    await upsertVectors({
      providerId: memory.vectorStoreId,
      namespace: chatVectorNamespace(input.spaceId),
      records: [
        {
          id: `${input.conversationId}_${Date.now().toString(36)}`,
          vector,
          text,
          metadata: {
            conversationId: input.conversationId,
            spaceId: input.spaceId,
          },
        },
      ],
    });
  } catch {
    // Best-effort indexing. Chat already succeeded.
  }
}

export default ChatPanel;
