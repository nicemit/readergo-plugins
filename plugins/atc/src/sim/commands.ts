import type { Aircraft, AircraftState, AtcCommandId } from './types';

const LABELS: Record<AircraftState, string> = {
  at_gate: 'At gate',
  pushback: 'Pushback',
  taxi: 'Taxiing',
  holding: 'Holding',
  hold: 'Holding short',
  line_up: 'Lined up',
  takeoff: 'Taking off',
  airborne: 'Airborne',
  on_final: 'On final',
  cleared_land: 'Cleared to land',
  rollout: 'Rollout',
  vacate: 'Vacating',
  done: 'Done',
};

const COMMAND_LABELS: Record<AtcCommandId, string> = {
  pushback: 'Pushback',
  taxi_to_hold: 'Taxi to hold',
  line_up: 'Line up',
  cleared_takeoff: 'Cleared takeoff',
  cleared_land: 'Cleared land',
  vacate: 'Vacate',
  taxi_to_gate: 'Taxi to gate',
  hold: 'Hold',
};

export function stateLabel(state: AircraftState): string {
  return LABELS[state] ?? state;
}

export function commandLabel(id: AtcCommandId): string {
  return COMMAND_LABELS[id] ?? id;
}

export const ALL_COMMANDS: AtcCommandId[] = [
  'pushback',
  'taxi_to_hold',
  'line_up',
  'cleared_takeoff',
  'cleared_land',
  'vacate',
  'taxi_to_gate',
  'hold',
];

/** Legal next clearances for an aircraft in its current state. */
export function legalCommands(ac: Aircraft): AtcCommandId[] {
  if (ac.finished || ac.state === 'done' || ac.state === 'airborne') return [];

  switch (ac.state) {
    case 'at_gate':
      return ac.kind === 'dep' ? ['pushback'] : [];
    case 'pushback':
      return ['taxi_to_hold', 'hold'];
    case 'taxi':
      return ['hold'];
    case 'holding':
      // Resume depends on kind / prior intent.
      if (ac.kind === 'dep') {
        if (ac.nodeId.startsWith('hold_') || ac.clearance?.includes('hold')) {
          return ['taxi_to_hold', 'line_up', 'hold'];
        }
        return ['taxi_to_hold', 'taxi_to_gate', 'hold'];
      }
      return ['taxi_to_gate', 'hold'];
    case 'hold':
      return ['line_up', 'cleared_takeoff', 'hold'];
    case 'line_up':
      return ['cleared_takeoff', 'hold'];
    case 'takeoff':
      return [];
    case 'on_final':
      return ['cleared_land'];
    case 'cleared_land':
      return [];
    case 'rollout':
      return ['vacate'];
    case 'vacate':
      return ['taxi_to_gate'];
    default:
      return [];
  }
}

export function isValidCommand(id: string): id is AtcCommandId {
  return (ALL_COMMANDS as string[]).includes(id);
}
