import type { Plugin, PluginContext, PluginManifest } from '@readergo/plugin-sdk';
import {
  CHAT_MODEL_UI_CAPABILITY_ID,
  SETTINGS_SLOT_PAGE,
  type ChatModelUiCapability,
} from '@readergo/plugin-sdk';
import {
  decide,
  decideChoice,
  decideNoul,
  decideScore,
} from './actions';
import { PLUGIN_ID } from './contract';
import { DecisionPanel } from './DecisionPanel';
import { SettingsPanel } from './SettingsPanel';

const manifest: PluginManifest = {
  id: PLUGIN_ID,
  name: 'Jev',
  version: '0.3.2',
  description:
    'System One decisions UI and agent/MCP tools over the decisions capability.',
  category: 'feature',
  provides: ['extension-slot'],
  // Browser half talks to runtime over agent-bus only. `decisions` is a
  // runtime-only capability (OpenRouter registers into it) - do not require
  // it here or PluginManager aborts UI activate.
  requires: ['agent-bus', 'chat-model-ui'],
  permissions: ['ai:use'],
  trust: 'trusted',
  source: 'external',
  runtime: 'local',
};

let pluginContext: PluginContext | null = null;

function getCtx(): PluginContext {
  if (!pluginContext) throw new Error('Jev plugin is not active');
  return pluginContext;
}

function matchesJevModel(model: string): boolean {
  const value = model.trim().toLowerCase();
  if (!value) return false;
  return value.includes('jev');
}

const plugin: Plugin = {
  manifest,

  async activate(context: PluginContext) {
    pluginContext = context;

    await context.registerCommand({
      id: 'readergo.jev.decide',
      title: 'Jev Decide',
      description:
        'Ask TypeSafe Jev one or more typed questions (choice, score, noul) over a shared state.',
      category: 'AI',
      exposeAsTool: true,
      toolName: 'jev_decide',
      inputSchema: {
        type: 'object',
        required: ['state', 'questions'],
        properties: {
          state: {
            description:
              'Context to judge: a string, object, or array. Prefer a short object with named fields.',
          },
          questions: {
            type: 'object',
            description:
              'Map of question id → { type, instructions, criteria }. Types: choice (criteria object), score (criteria array low→high), noul (instructions only).',
          },
          model: {
            type: 'string',
            description: 'Optional model pin, e.g. jev-latest or jev-1.13.0',
          },
        },
      },
      handler: async (payload) =>
        decide(getCtx(), payload as Record<string, unknown>),
    });

    await context.registerCommand({
      id: 'readergo.jev.choice',
      title: 'Jev Choice',
      description: 'Ask Jev to pick exactly one labelled option.',
      category: 'AI',
      exposeAsTool: true,
      toolName: 'jev_choice',
      inputSchema: {
        type: 'object',
        required: ['state', 'instructions', 'options'],
        properties: {
          state: { description: 'Context to judge' },
          instructions: { type: 'string' },
          options: {
            type: 'object',
            description: 'Map of option id → description (at least 2)',
          },
          model: { type: 'string' },
        },
      },
      handler: async (payload) =>
        decideChoice(getCtx(), payload as {
          state?: unknown;
          instructions?: string;
          options?: Record<string, string | null>;
          model?: string;
        }),
    });

    await context.registerCommand({
      id: 'readergo.jev.score',
      title: 'Jev Score',
      description: 'Ask Jev to place state on an ordered scale.',
      category: 'AI',
      exposeAsTool: true,
      toolName: 'jev_score',
      inputSchema: {
        type: 'object',
        required: ['state', 'instructions', 'levels'],
        properties: {
          state: { description: 'Context to judge' },
          instructions: { type: 'string' },
          levels: {
            type: 'array',
            items: { type: 'string' },
            description: 'Ordered level descriptions, low → high (at least 2)',
          },
          model: { type: 'string' },
        },
      },
      handler: async (payload) =>
        decideScore(getCtx(), payload as {
          state?: unknown;
          instructions?: string;
          levels?: string[];
          model?: string;
        }),
    });

    await context.registerCommand({
      id: 'readergo.jev.noul',
      title: 'Jev Noul',
      description: 'Ask Jev a calibrated yes/no (returns probability 0–1).',
      category: 'AI',
      exposeAsTool: true,
      toolName: 'jev_noul',
      inputSchema: {
        type: 'object',
        required: ['state', 'instructions'],
        properties: {
          state: { description: 'Context to judge' },
          instructions: { type: 'string' },
          criteria: {
            type: 'object',
            properties: {
              true: { type: 'string' },
              false: { type: 'string' },
            },
          },
          model: { type: 'string' },
        },
      },
      handler: async (payload) =>
        decideNoul(getCtx(), payload as {
          state?: unknown;
          instructions?: string;
          criteria?: { true?: string; false?: string };
          model?: string;
        }),
    });

    const modelUi = await context.getCapability<ChatModelUiCapability>(
      CHAT_MODEL_UI_CAPABILITY_ID,
    );
    if (!modelUi) {
      context.log.warn(
        'chat-model-ui is missing. Open Chat and set the model to a jev* id after the host registers it.',
      );
    } else {
      modelUi.register({
        id: `${PLUGIN_ID}.chat-model`,
        order: 40,
        title: 'Jev',
        match: matchesJevModel,
        Panel: ({ model, onClose, variant }) => (
          <DecisionPanel
            context={getCtx()}
            modelHint={model}
            onClose={onClose}
            variant={variant}
          />
        ),
      });
    }

    await context.registerCapability('extension-slot', {
      id: `${PLUGIN_ID}.settings`,
      slotId: SETTINGS_SLOT_PAGE,
      order: 45,
      component: () => <SettingsPanel context={getCtx()} />,
      ownerId: PLUGIN_ID,
    });

    context.log.info('Jev ready (chat model UI + tools)');
  },

  deactivate(context: PluginContext) {
    pluginContext = null;
    context.log.info('Jev deactivated');
  },
};

export default plugin;
