import { memo, useCallback, useMemo, useState } from 'react';
import { Bot, Check, Copy, Loader2, Scissors } from 'lucide-react';
import type { ChatRunInfo, GenerativeUiSpec } from '@readergo/plugin-contracts';
import {
  AiMark,
  ChatMarkdown,
  type GenerativeUiHostCapability,
} from '@readergo/plugin-sdk';
import { formatAbsoluteTime, formatRelativeTime } from './formatRelativeTime';

async function writeClipboard(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const holder = document.createElement('textarea');
    holder.value = text;
    holder.setAttribute('readonly', '');
    holder.style.position = 'fixed';
    holder.style.left = '-9999px';
    document.body.appendChild(holder);
    holder.select();
    document.execCommand('copy');
    document.body.removeChild(holder);
  }
}

function agentLabel(runInfo?: ChatRunInfo): string {
  return runInfo?.agentName || runInfo?.agentSdkId || 'Unknown agent';
}

function providerName(runInfo?: ChatRunInfo): string {
  return runInfo?.providerName || runInfo?.providerId || 'Unknown provider';
}

function modelLabel(model?: string): string {
  if (!model) return 'Unknown model';
  return model.split('/').pop() || model;
}

export const ChatMessageBubble = memo(function ChatMessageBubble({
  role,
  text,
  createdAt,
  hasSourceSelection,
  isStreamingPlaceholder,
  uiSpec,
  runInfo,
  generativeUi,
}: {
  role: 'user' | 'assistant' | 'system';
  text: string;
  createdAt?: number;
  hasSourceSelection?: boolean;
  isStreamingPlaceholder?: boolean;
  uiSpec?: GenerativeUiSpec | null;
  runInfo?: ChatRunInfo;
  generativeUi?: GenerativeUiHostCapability | null;
}) {
  const [copied, setCopied] = useState(false);
  const timeLabel = createdAt ? formatRelativeTime(createdAt) : '';
  const timeTitle = createdAt ? formatAbsoluteTime(createdAt) : undefined;
  const SpecView = generativeUi?.SpecView;

  const recovered = useMemo(() => {
    if (uiSpec || !generativeUi || role !== 'assistant' || !text.trim()) {
      return { prose: text, spec: uiSpec ?? null };
    }
    return generativeUi.extractFromAssistantText(text);
  }, [generativeUi, role, text, uiSpec]);

  const displayText = recovered.prose;
  const displaySpec = uiSpec ?? recovered.spec;
  const copySource = displayText.trim() ? displayText : text;

  const copyMessage = useCallback(() => {
    void writeClipboard(copySource).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  }, [copySource]);

  return (
    <div
      className={`flex flex-col ${role === 'user' ? 'items-end' : 'items-start'} gap-1`}
    >
      {role === 'user' && hasSourceSelection ? (
        <div className="flex items-center gap-1 text-[10px] text-muted-foreground select-none">
          <Scissors className="h-3 w-3 text-primary" />
          <span>with selection</span>
        </div>
      ) : null}
      {role === 'user' ? (
        <>
          <div className="max-w-[85%] select-text whitespace-pre-wrap rounded-2xl rounded-tr-xs bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground shadow-xs">
            {text}
          </div>
          {timeLabel ? (
            <span
              className="px-1 text-[10px] text-muted-foreground/80 select-none"
              title={timeTitle}
            >
              {timeLabel}
            </span>
          ) : null}
        </>
      ) : (
        <div className="w-full space-y-2 rounded-2xl rounded-tl-xs border border-border/70 bg-card/60 p-4 text-sm shadow-xs">
          <div className="flex items-center justify-between border-b border-border/40 pb-2 text-xs text-muted-foreground select-none">
            <div className="flex items-center gap-1.5 font-medium text-foreground/90">
              <AiMark className="h-3.5 w-3.5 text-primary" />
              <span>Assistant</span>
              {timeLabel ? (
                <span className="font-normal text-muted-foreground/80" title={timeTitle}>
                  · {timeLabel}
                </span>
              ) : null}
            </div>
            {copySource ? (
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={copyMessage}
                className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Copy message"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" />
                    <span className="font-medium text-emerald-500">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
          <div
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-muted-foreground/80 select-none"
            title={
              runInfo?.runId
                ? `Run ${runInfo.runId}`
                : runInfo
                  ? 'Run details recorded with this message'
                  : 'Run details were not recorded for this message'
            }
          >
            <span className="inline-flex items-center gap-1">
              <Bot className="h-3 w-3" />
              <span>{agentLabel(runInfo)}</span>
            </span>
            <span className="opacity-50">·</span>
            <span>{providerName(runInfo)}</span>
            <span className="opacity-50">·</span>
            <span title={runInfo?.model ? `Model: ${runInfo.model}` : 'Model not recorded'}>
              {modelLabel(runInfo?.model)}
            </span>
          </div>
          {displayText.trim() ? (
            <ChatMarkdown text={displayText} />
          ) : isStreamingPlaceholder && !displaySpec ? (
            <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground select-none">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              <span>Thinking…</span>
            </div>
          ) : null}
          {displaySpec && SpecView ? <SpecView spec={displaySpec} /> : null}
        </div>
      )}
    </div>
  );
});
