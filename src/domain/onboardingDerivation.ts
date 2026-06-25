/**
 * src/domain/onboardingDerivation.ts
 *
 * Pure derivation for onboarding v2 (form-aligned). No side effects, no storage, no React.
 *
 * Archetype 2×2 is derived from the six scenario answers (Q4–Q9). Each answer maps to one
 * archetype; each archetype implies an agency pole (Author/Protagonist) and a pressure pole
 * (Push/Pull). Votes are tallied per axis, with Q6 (compliment) weighted on the AGENCY axis
 * and Q8 (high-stakes) weighted on the PRESSURE axis — the two dominant signals.
 *
 *   Architect = Author  + Push      Alchemist = Author     + Pull
 *   Sentinel  = Protagonist + Push   Tide      = Protagonist + Pull
 *
 * Also derives the engine fields the form no longer asks as enums:
 *   - desiredState  (DesiredCategory) ← Q13 free text, on-device keyword classification
 *   - seasonalFocus ← winning archetype
 *   - movementBaseline ← existing-routine text (Q16)
 *   - preferredDuration ← Q15 bucket
 */

import type {
  Archetype,
  AgencyStructure,
  ComplexityTolerance,
  DesiredStateCategory,
  MovementBaseline,
  OnboardingProfile,
  OverwhelmStyle,
  PressureResponse,
  SeasonalFocus,
  SensoryStyle,
  AvailableMorningTime,
} from '../../domain/types';

type Ctx = Partial<OnboardingProfile>;

// ─── Answer → archetype mapping (approved 2026-06-25) ───────────────────────────

const ANSWER_ARCHETYPE: Record<string, Record<string, Archetype>> = {
  firstFifteen: { jumps_ahead: 'Architect', steady: 'Alchemist', needs_clear: 'Sentinel', slow_heavy: 'Tide' },
  workspaceShape: { finish_then_next: 'Architect', buzz_refresh: 'Alchemist', safe_mode: 'Sentinel', too_many_tabs: 'Tide' },
  complimentResponse: { as_planned: 'Architect', know_better: 'Alchemist', glad_noticed: 'Sentinel', got_lucky: 'Tide' },
  disruptionResponse: { protect: 'Architect', worth_it: 'Alchemist', wake_earlier: 'Sentinel', find_later: 'Tide' },
  highStakesResponse: { cram: 'Architect', distract: 'Alchemist', reorganize: 'Sentinel', step_away: 'Tide' },
  aheadAction: { pull_forward: 'Architect', redo: 'Alchemist', longer_break: 'Sentinel', check_phone: 'Tide' },
};

const ARCHETYPE_AGENCY: Record<Archetype, AgencyStructure> = {
  Architect: 'Author', Alchemist: 'Author', Sentinel: 'Protagonist', Tide: 'Protagonist',
};
const ARCHETYPE_PRESSURE: Record<Archetype, PressureResponse> = {
  Architect: 'Push', Alchemist: 'Pull', Sentinel: 'Push', Tide: 'Pull',
};

const SCENARIO_FIELDS = [
  'firstFifteen', 'workspaceShape', 'complimentResponse', 'disruptionResponse', 'highStakesResponse', 'aheadAction',
] as const;

// Q6 (compliment) is the dominant AGENCY signal; Q8 (high-stakes) the dominant PRESSURE signal.
const AGENCY_WEIGHT: Record<string, number> = { complimentResponse: 2 };
const PRESSURE_WEIGHT: Record<string, number> = { highStakesResponse: 2 };

function scenarioArchetype(field: string, value: unknown): Archetype | null {
  if (typeof value !== 'string') return null;
  return ANSWER_ARCHETYPE[field]?.[value] ?? null;
}

function agencyVotes(ctx: Ctx): AgencyStructure[] {
  const votes: AgencyStructure[] = [];
  for (const f of SCENARIO_FIELDS) {
    const arc = scenarioArchetype(f, (ctx as Record<string, unknown>)[f]);
    if (!arc) continue;
    const w = AGENCY_WEIGHT[f] ?? 1;
    for (let i = 0; i < w; i++) votes.push(ARCHETYPE_AGENCY[arc]);
  }
  return votes;
}

function pressureVotes(ctx: Ctx): PressureResponse[] {
  const votes: PressureResponse[] = [];
  for (const f of SCENARIO_FIELDS) {
    const arc = scenarioArchetype(f, (ctx as Record<string, unknown>)[f]);
    if (!arc) continue;
    const w = PRESSURE_WEIGHT[f] ?? 1;
    for (let i = 0; i < w; i++) votes.push(ARCHETYPE_PRESSURE[arc]);
  }
  return votes;
}

/** Majority pole + agreement ratio (winners / votesCast). Empty → fallback pole, 0 agreement. */
function tally<T extends string>(votes: T[], fallback: T): { value: T; agreement: number } {
  if (votes.length === 0) return { value: fallback, agreement: 0 };
  const counts = new Map<T, number>();
  for (const v of votes) counts.set(v, (counts.get(v) ?? 0) + 1);
  let value = fallback;
  let max = -1;
  for (const [k, n] of counts) {
    if (n > max) { max = n; value = k; }
  }
  return { value, agreement: max / votes.length };
}

export function deriveAgency(ctx: Ctx): AgencyStructure {
  return tally<AgencyStructure>(agencyVotes(ctx), 'Protagonist').value;
}

export function derivePressure(ctx: Ctx): PressureResponse {
  return tally<PressureResponse>(pressureVotes(ctx), 'Pull').value;
}

/** Confidence from how cleanly each axis agrees. Combined = average of the two axes, floored at 0.5. */
export function deriveArchetypeConfidence(ctx: Ctx): number {
  const a = tally<AgencyStructure>(agencyVotes(ctx), 'Protagonist').agreement;
  const p = tally<PressureResponse>(pressureVotes(ctx), 'Pull').agreement;
  const combined = (a + p) / 2;
  return Math.max(0.5, Math.round(combined * 100) / 100);
}

// ─── Q13 free text → DesiredCategory (on-device, deterministic) ──────────────────

const DESIRED_STATE_KEYWORDS: Array<[DesiredStateCategory, RegExp]> = [
  ['REGULATION', /\b(calm|settl|steady|ground|rest|ease|peace|relax|unhurried|center|regulat|quiet)\w*/i],
  ['SOVEREIGNTY', /\b(control|command|charge|sovereign|own|decisive|capable|strong|confiden|autonom|in control)\w*/i],
  ['TRANSFORMATION', /\b(transform|change|growth|grow|become|new|different|breakthrough|reinvent)\w*/i],
  ['MOMENTUM', /\b(momentum|energ|motivat|productiv|moving|drive|accomplish|get going|ready|forward|crush|ship)\w*/i],
  ['CLARITY', /\b(clear|clarity|focus|sharp|organi|uncluttered|present|head)\w*/i],
];

/** Classify the free-text "what do you want to feel" answer into the 5-category gap-score enum. */
export function classifyDesiredState(text: string | null | undefined): DesiredStateCategory {
  if (!text) return 'CLARITY';
  for (const [category, re] of DESIRED_STATE_KEYWORDS) {
    if (re.test(text)) return category;
  }
  return 'CLARITY';
}

// ─── Engine fields the form no longer asks ──────────────────────────────────────

/** seasonalFocus derived from the winning archetype. */
export function deriveSeasonalFocus(archetype: Archetype): SeasonalFocus {
  switch (archetype) {
    case 'Architect': return 'Preparing';
    case 'Alchemist': return 'Building';
    case 'Sentinel': return 'Stabilising';
    case 'Tide': return 'Recovering';
    default: return 'Stabilising';
  }
}

const STRONG_MOVEMENT = /\b(gym|run|jog|workout|exercise|lift|swim|yoga|pilates|hiit|crossfit|train)\w*/i;
const LIGHT_MOVEMENT = /\b(walk|stretch|bike|cycl|move|movement)\w*/i;

/** movementBaseline from the existing-routine free text (Q16). Neutral default when unknown. */
export function deriveMovementBaseline(existingRoutine: string | null | undefined): MovementBaseline {
  if (!existingRoutine) return 'occasional';
  if (STRONG_MOVEMENT.test(existingRoutine)) return 'regular';
  if (LIGHT_MOVEMENT.test(existingRoutine)) return 'occasional';
  return 'rare';
}

/** preferredDuration (minutes) from the Q15 bucket. */
export function deriveAvailableMinutes(bucket: AvailableMorningTime | null | undefined): number {
  switch (bucket) {
    case 'under_30': return 25;
    case '30_60': return 45;
    case '60_90': return 75;
    case 'over_90': return 120;
    default: return 30;
  }
}

// ─── Safe defaults for the remaining dropped fields ─────────────────────────────

export const ONBOARDING_DEFAULTS: {
  complexityTolerance: ComplexityTolerance;
  needsRationale: boolean;
  sensoryStyle: SensoryStyle;
  overwhelmStyle: OverwhelmStyle;
} = {
  complexityTolerance: 'simple',
  needsRationale: true,
  sensoryStyle: 'quiet',
  overwhelmStyle: 'reduction',
};
