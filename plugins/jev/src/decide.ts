/**
 * Request builders / validation for decisions calls.
 * HTTP lives in the selected decisions provider (OpenRouter), not here.
 */
import type {
  DecisionsQuestion,
  DecisionsRequest,
  DecisionsState,
} from '@readergo/plugin-contracts';
import { DEFAULT_MODEL } from './contract';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeModelId(model: string): string {
  const trimmed = model.trim();
  if (!trimmed) return DEFAULT_MODEL;
  if (trimmed.startsWith('~') || trimmed.includes('/')) return trimmed;
  if (trimmed.startsWith('jev-')) return `~typesafe/${trimmed}`;
  return trimmed;
}

export function normalizeState(state: unknown): DecisionsState {
  if (typeof state === 'string') return state;
  if (Array.isArray(state) || isPlainObject(state)) return state as DecisionsState;
  if (state == null) return '';
  return String(state);
}

export function validateQuestion(
  name: string,
  question: unknown,
): DecisionsQuestion {
  if (!isPlainObject(question)) {
    throw new Error(`Question "${name}" must be an object`);
  }
  const type = question.type;
  const instructions =
    typeof question.instructions === 'string' ? question.instructions.trim() : '';

  if (type === 'choice') {
    if (!isPlainObject(question.criteria)) {
      throw new Error(`choice "${name}" needs a criteria object of option → description`);
    }
    const criteria: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(question.criteria)) {
      if (!key.trim()) continue;
      if (value == null) {
        criteria[key] = null;
      } else if (typeof value === 'string') {
        criteria[key] = value;
      } else {
        criteria[key] = JSON.stringify(value);
      }
    }
    if (Object.keys(criteria).length < 2) {
      throw new Error(`choice "${name}" needs at least 2 options in criteria`);
    }
    if (!instructions) {
      throw new Error(`choice "${name}" needs instructions`);
    }
    return { type: 'choice', instructions, criteria };
  }

  if (type === 'score') {
    if (!Array.isArray(question.criteria) || question.criteria.length < 2) {
      throw new Error(`score "${name}" needs a criteria array of at least 2 levels`);
    }
    const criteria = question.criteria.map((level) =>
      typeof level === 'string' ? level : JSON.stringify(level),
    );
    if (!instructions) {
      throw new Error(`score "${name}" needs instructions`);
    }
    return { type: 'score', instructions, criteria };
  }

  if (type === 'noul') {
    if (!instructions) {
      throw new Error(`noul "${name}" needs instructions`);
    }
    const out: DecisionsQuestion = { type: 'noul', instructions };
    if (isPlainObject(question.criteria)) {
      const criteria: { true?: string; false?: string } = {};
      if (typeof question.criteria.true === 'string') {
        criteria.true = question.criteria.true;
      }
      if (typeof question.criteria.false === 'string') {
        criteria.false = question.criteria.false;
      }
      if (Object.keys(criteria).length > 0) out.criteria = criteria;
    }
    return out;
  }

  throw new Error(
    `Question "${name}" type must be choice, score, or noul (got ${String(type)})`,
  );
}

export function normalizeDecideRequest(raw: {
  state?: unknown;
  questions?: unknown;
  model?: unknown;
  providerId?: unknown;
}): Omit<DecisionsRequest, 'providerId'> & { providerId?: string } {
  const state = normalizeState(raw.state);
  if (
    (typeof state === 'string' && !state.trim()) ||
    (Array.isArray(state) && state.length === 0) ||
    (isPlainObject(state) && Object.keys(state).length === 0)
  ) {
    throw new Error('state is required');
  }

  if (!isPlainObject(raw.questions) || Object.keys(raw.questions).length === 0) {
    throw new Error('questions must be a non-empty map');
  }

  const questions: Record<string, DecisionsQuestion> = {};
  for (const [name, question] of Object.entries(raw.questions)) {
    if (!/^[a-z][a-z0-9_]*$/i.test(name)) {
      throw new Error(
        `Question id "${name}" must be letters, digits, or underscores`,
      );
    }
    questions[name] = validateQuestion(name, question);
  }

  const model =
    typeof raw.model === 'string' && raw.model.trim()
      ? normalizeModelId(raw.model)
      : undefined;
  const providerId =
    typeof raw.providerId === 'string' && raw.providerId.trim()
      ? raw.providerId.trim()
      : undefined;

  return { state, questions, model, providerId };
}

export function choiceRequest(input: {
  state: unknown;
  instructions: string;
  options: Record<string, string | null>;
  model?: string;
  questionId?: string;
}) {
  const id = input.questionId?.trim() || 'answer';
  return normalizeDecideRequest({
    state: input.state,
    model: input.model,
    questions: {
      [id]: {
        type: 'choice',
        instructions: input.instructions,
        criteria: input.options,
      },
    },
  });
}

export function scoreRequest(input: {
  state: unknown;
  instructions: string;
  levels: string[];
  model?: string;
  questionId?: string;
}) {
  const id = input.questionId?.trim() || 'answer';
  return normalizeDecideRequest({
    state: input.state,
    model: input.model,
    questions: {
      [id]: {
        type: 'score',
        instructions: input.instructions,
        criteria: input.levels,
      },
    },
  });
}

export function noulRequest(input: {
  state: unknown;
  instructions: string;
  criteria?: { true?: string; false?: string };
  model?: string;
  questionId?: string;
}) {
  const id = input.questionId?.trim() || 'answer';
  return normalizeDecideRequest({
    state: input.state,
    model: input.model,
    questions: {
      [id]: {
        type: 'noul',
        instructions: input.instructions,
        criteria: input.criteria,
      },
    },
  });
}
