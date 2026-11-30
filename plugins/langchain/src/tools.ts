/**
 * LangChain tool adapter. Execution stays in createSharedAgentTools
 * (plugin-contracts), exactly like every other agent SDK.
 */
import { DynamicStructuredTool } from '@langchain/core/tools';
import type {
  AgentActivityCapability,
  AgentChatRequest,
  ChatStoreCapability,
  EmbeddingsCapability,
  FilesystemCapability,
  RemoteCallCapability,
  TagsCapability,
  VectorStoreCapability,
  WebSearchCapability,
} from '@readergo/plugin-contracts';
import { createSharedAgentTools } from '@readergo/plugin-contracts';

const TOOL_RESULT_CHAR_CAP = 100_000;

export interface LangChainToolDeps {
  req: AgentChatRequest;
  remote: RemoteCallCapability;
  fs: FilesystemCapability | null;
  chatStore: ChatStoreCapability | null;
  embeddings: EmbeddingsCapability | null;
  vectorStore: VectorStoreCapability | null;
  activity?: AgentActivityCapability | null;
  tags?: TagsCapability | null;
  webSearch?: WebSearchCapability | null;
}

export function createLangChainTools(input: LangChainToolDeps): DynamicStructuredTool[] {
  const shared = createSharedAgentTools({
    req: input.req,
    remote: input.remote,
    fs: input.fs,
    chatStore: input.chatStore,
    embeddings: input.embeddings,
    vectorStore: input.vectorStore,
    activity: input.activity ?? null,
    tags: input.tags ?? null,
    webSearch: input.webSearch ?? null,
  });
  // Pi runs tools sequentially. Keep the same behavior here so two writes in
  // one assistant turn cannot race each other through the same WebSocket.
  let queue: Promise<unknown> = Promise.resolve();

  return shared.map(
    (spec) =>
      new DynamicStructuredTool({
        name: spec.name,
        description: spec.description,
        schema: spec.inputSchema as never,
        func: async (args: unknown) => {
          try {
            const parsed =
              args && typeof args === 'object'
                ? (args as Record<string, unknown>)
                : {};
            const task = queue.then(() => spec.execute(parsed));
            queue = task.then(
              () => undefined,
              () => undefined,
            );
            return capText(jsonText(await task));
          } catch (err) {
            return errorText(err);
          }
        },
      }),
  );
}

function jsonText(value: unknown): string {
  try {
    const text = JSON.stringify(value);
    return typeof text === 'string' ? text : String(value ?? '');
  } catch {
    return String(value ?? '');
  }
}

function errorText(err: unknown): string {
  if (err instanceof Error && err.message) return `Tool call failed: ${err.message}`;
  return 'Tool call failed';
}

function capText(text: string): string {
  if (text.length <= TOOL_RESULT_CHAR_CAP) return text;
  return `${text.slice(0, TOOL_RESULT_CHAR_CAP)}\n[truncated]`;
}
