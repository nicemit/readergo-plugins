import type { JevAnswer, JevDecideResult } from './contract';

function formatOne(id: string, answer: JevAnswer): string {
  if (answer.type === 'choice') {
    return `${id}: choice=${answer.choice} confidence=${answer.confidence} probabilities=${JSON.stringify(answer.probabilities)}`;
  }
  if (answer.type === 'score') {
    const conf =
      typeof answer.confidence === 'number' ? ` confidence=${answer.confidence}` : '';
    const probs = answer.probabilities
      ? ` probabilities=${JSON.stringify(answer.probabilities)}`
      : '';
    return `${id}: score=${answer.score}${conf}${probs}`;
  }
  return `${id}: noul=${answer.noul}`;
}

/** Plain text tool/UI result so agents never see `[object Object]`. */
export function formatDecideForTool(result: JevDecideResult): string {
  const answers = Object.entries(result.response.answers).map(([id, answer]) =>
    formatOne(id, answer),
  );
  const usage = result.response.usage
    ? `usage: ${JSON.stringify(result.response.usage)}`
    : null;
  return [
    `provider: ${result.providerId}`,
    `model: ${result.response.model}`,
    ...answers,
    usage,
    `decidedAt: ${result.decidedAt}`,
  ]
    .filter(Boolean)
    .join('\n');
}
