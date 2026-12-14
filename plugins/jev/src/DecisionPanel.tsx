import { useEffect, useMemo, useState } from 'react';
import {
  DECISIONS_COMMAND_LIST,
  PLUGIN_CONFIG_COMMAND_GET_CONFIG,
  type DecisionsProviderInfo,
} from '@readergo/plugin-contracts';
import { Loader2, Scale } from 'lucide-react';
import type { HostContext } from './actions';
import { decideForUi } from './actions';
import { CredentialLineage } from './CredentialLineage';
import {
  DEFAULT_MODEL,
  DEFAULT_PROVIDER_ID,
  PLUGIN_ID,
  type JevDecideResult,
  type JevQuestionType,
} from './contract';
import { formatDecideForTool } from './format';

type OptionRow = { id: string; description: string };

function emptyOptions(): OptionRow[] {
  return [
    { id: 'a', description: '' },
    { id: 'b', description: '' },
  ];
}

export function DecisionPanel({
  context,
  modelHint,
}: {
  context: HostContext;
  modelHint?: string;
  onClose?: () => void;
  variant?: 'page' | 'dock';
}) {
  const [stateText, setStateText] = useState('');
  const [questionType, setQuestionType] = useState<JevQuestionType>('choice');
  const [instructions, setInstructions] = useState('');
  const [options, setOptions] = useState<OptionRow[]>(emptyOptions);
  const [levelsText, setLevelsText] = useState('routine\ntoday\nurgent\ncritical');
  const [model, setModel] = useState(
    modelHint?.trim() || DEFAULT_MODEL,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<JevDecideResult | null>(null);
  const [provider, setProvider] = useState<DecisionsProviderInfo | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [listed, cfg] = await Promise.all([
          context.executeCommand(DECISIONS_COMMAND_LIST) as Promise<
            DecisionsProviderInfo[]
          >,
          context.executeCommand(PLUGIN_CONFIG_COMMAND_GET_CONFIG, {
            pluginId: PLUGIN_ID,
          }) as Promise<Record<string, unknown> | null>,
        ]);
        const providers = Array.isArray(listed) ? listed : [];
        const preferred =
          typeof cfg?.providerId === 'string' && cfg.providerId.trim()
            ? cfg.providerId.trim()
            : DEFAULT_PROVIDER_ID;
        setProvider(
          providers.find((p) => p.id === preferred) || providers[0] || null,
        );
        if (modelHint?.trim()) {
          setModel(modelHint.trim());
          return;
        }
        const stored = cfg?.model;
        if (typeof stored === 'string' && stored.trim()) {
          setModel(stored.trim());
        }
      } catch {
        // Local Runtime may be offline; keep defaults.
      }
    })();
  }, [context, modelHint]);

  const levels = useMemo(
    () =>
      levelsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    [levelsText],
  );

  const run = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const question =
        questionType === 'choice'
          ? {
              type: 'choice' as const,
              instructions,
              criteria: Object.fromEntries(
                options
                  .filter((row) => row.id.trim())
                  .map((row) => [row.id.trim(), row.description.trim() || null]),
              ),
            }
          : questionType === 'score'
            ? {
                type: 'score' as const,
                instructions,
                criteria: levels,
              }
            : {
                type: 'noul' as const,
                instructions,
              };

      const next = await decideForUi(context, {
        state: stateText,
        model: model.trim() || undefined,
        questions: { answer: question },
      });
      setResult(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-auto p-3 space-y-4 text-sm">
      <div className="flex items-start gap-2">
        <Scale className="h-4 w-4 text-foreground shrink-0 mt-0.5" />
        <div className="min-w-0">
          <div className="text-sm font-semibold text-foreground">Jev</div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Opened from Chat when the model matches jev. Tools:{' '}
            <code className="font-mono">jev_decide</code>, …
          </p>
        </div>
      </div>

      <CredentialLineage context={context} credential={provider?.credential} />

      <label className="block space-y-1.5">
        <span className="text-[11px] font-medium text-foreground">State</span>
        <textarea
          value={stateText}
          onChange={(e) => setStateText(e.target.value)}
          rows={4}
          placeholder="Context Jev should judge…"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs leading-relaxed resize-y"
        />
      </label>

      <div className="flex flex-wrap gap-1.5">
        {(['choice', 'score', 'noul'] as JevQuestionType[]).map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setQuestionType(type)}
            className={`px-2.5 py-1 rounded-md text-[11px] border ${
              questionType === type
                ? 'bg-primary text-primary-foreground border-primary'
                : 'border-border bg-background text-muted-foreground hover:bg-muted'
            }`}
          >
            {type}
          </button>
        ))}
      </div>

      <label className="block space-y-1.5">
        <span className="text-[11px] font-medium text-foreground">Instructions</span>
        <textarea
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          rows={2}
          placeholder={
            questionType === 'noul'
              ? 'Escalate to a human now?'
              : questionType === 'score'
                ? 'How urgent is this?'
                : 'Where should this go?'
          }
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs leading-relaxed resize-y"
        />
      </label>

      {questionType === 'choice' ? (
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-foreground">Options</div>
          {options.map((row, index) => (
            <div key={index} className="flex gap-1.5">
              <input
                value={row.id}
                onChange={(e) => {
                  const next = [...options];
                  next[index] = { ...row, id: e.target.value };
                  setOptions(next);
                }}
                placeholder="id"
                className="w-20 rounded-md border border-border bg-background px-2 py-1.5 text-[11px] font-mono"
              />
              <input
                value={row.description}
                onChange={(e) => {
                  const next = [...options];
                  next[index] = { ...row, description: e.target.value };
                  setOptions(next);
                }}
                placeholder="description"
                className="flex-1 rounded-md border border-border bg-background px-2 py-1.5 text-[11px]"
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              setOptions((prev) => [...prev, { id: '', description: '' }])
            }
            className="text-[11px] text-muted-foreground hover:text-foreground"
          >
            + option
          </button>
        </div>
      ) : null}

      {questionType === 'score' ? (
        <label className="block space-y-1.5">
          <span className="text-[11px] font-medium text-foreground">
            Levels (low → high, one per line)
          </span>
          <textarea
            value={levelsText}
            onChange={(e) => setLevelsText(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono leading-relaxed resize-y"
          />
        </label>
      ) : null}

      <label className="block space-y-1.5">
        <span className="text-[11px] font-medium text-foreground">Model</span>
        <input
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder={DEFAULT_MODEL}
          className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono"
        />
      </label>

      <button
        type="button"
        disabled={busy || !stateText.trim() || !instructions.trim()}
        onClick={() => void run()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Scale className="h-3.5 w-3.5" />}
        Decide
      </button>

      {error ? <p className="text-[11px] text-rose-500 whitespace-pre-wrap">{error}</p> : null}

      {result ? (
        <pre className="rounded-lg border border-border bg-muted/40 p-3 text-[11px] font-mono overflow-auto whitespace-pre-wrap">
          {formatDecideForTool(result)}
        </pre>
      ) : null}
    </div>
  );
}
