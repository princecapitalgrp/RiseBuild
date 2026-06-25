/**
 * Tests for onboarding v2 derivation (form-aligned). Archetype is load-bearing, so the
 * weighted tally, the on-device DesiredCategory classification, and the engine-field
 * derivations are covered explicitly.
 */
import type { OnboardingProfile } from '../../domain/types';
import {
  deriveAgency,
  derivePressure,
  deriveArchetypeConfidence,
  classifyDesiredState,
  deriveSeasonalFocus,
  deriveMovementBaseline,
  deriveAvailableMinutes,
  ONBOARDING_DEFAULTS,
} from './onboardingDerivation';

type Ctx = Partial<OnboardingProfile>;

// Answer→archetype reminder:
//   Architect = Author+Push   Alchemist = Author+Pull
//   Sentinel  = Protag+Push    Tide      = Protag+Pull

describe('deriveAgency', () => {
  it('returns Author when scenario answers map mostly to Architect/Alchemist', () => {
    const ctx: Ctx = {
      firstFifteen: 'jumps_ahead',        // Architect → Author
      workspaceShape: 'finish_then_next', // Architect → Author
      complimentResponse: 'as_planned',   // Architect → Author (×2 weighted)
      disruptionResponse: 'find_later',   // Tide → Protagonist
      highStakesResponse: 'step_away',    // Tide → Protagonist
      aheadAction: 'longer_break',        // Sentinel → Protagonist
    };
    expect(deriveAgency(ctx)).toBe('Author');
  });

  it('weights Q6 (compliment) on the agency axis', () => {
    // 3 Protagonist singles vs Q6 Author counted twice → with the weight, Author should
    // at least tie/lead; flip Q6 to a Protagonist answer and Protagonist clearly wins.
    const protagonistQ6: Ctx = {
      firstFifteen: 'steady',             // Alchemist → Author
      workspaceShape: 'safe_mode',        // Sentinel → Protagonist
      complimentResponse: 'got_lucky',    // Tide → Protagonist (×2)
      disruptionResponse: 'wake_earlier', // Sentinel → Protagonist
      highStakesResponse: 'cram',         // Architect → Author
      aheadAction: 'pull_forward',        // Architect → Author
    };
    expect(deriveAgency(protagonistQ6)).toBe('Protagonist');
  });

  it('falls back to Protagonist with no answers', () => {
    expect(deriveAgency({})).toBe('Protagonist');
  });
});

describe('derivePressure', () => {
  it('returns Push when answers map mostly to Architect/Sentinel', () => {
    const ctx: Ctx = {
      firstFifteen: 'jumps_ahead',        // Architect → Push
      workspaceShape: 'safe_mode',        // Sentinel → Push
      complimentResponse: 'glad_noticed', // Sentinel → Push
      disruptionResponse: 'find_later',   // Tide → Pull
      highStakesResponse: 'cram',         // Architect → Push (×2 weighted)
      aheadAction: 'longer_break',        // Sentinel → Push
    };
    expect(derivePressure(ctx)).toBe('Push');
  });
});

describe('deriveArchetypeConfidence', () => {
  it('is high when both axes agree cleanly', () => {
    const ctx: Ctx = {
      firstFifteen: 'jumps_ahead',
      workspaceShape: 'finish_then_next',
      complimentResponse: 'as_planned',
      disruptionResponse: 'protect',
      highStakesResponse: 'cram',
      aheadAction: 'pull_forward',
    }; // all Architect → Author+Push unanimous
    expect(deriveArchetypeConfidence(ctx)).toBeGreaterThanOrEqual(0.9);
  });

  it('never drops below the 0.5 floor', () => {
    expect(deriveArchetypeConfidence({})).toBeGreaterThanOrEqual(0.5);
  });
});

describe('classifyDesiredState', () => {
  it('maps free text to a desired category by keyword', () => {
    expect(classifyDesiredState('I want to feel calm and settled')).toBe('REGULATION');
    expect(classifyDesiredState('clear and focused')).toBe('CLARITY');
    expect(classifyDesiredState('in control and decisive')).toBe('SOVEREIGNTY');
    expect(classifyDesiredState('I want to transform and grow')).toBe('TRANSFORMATION');
    expect(classifyDesiredState('momentum and energy')).toBe('MOMENTUM');
  });

  it('defaults to CLARITY for empty/unknown text', () => {
    expect(classifyDesiredState(null)).toBe('CLARITY');
    expect(classifyDesiredState('asdfqwer')).toBe('CLARITY');
  });
});

describe('deriveSeasonalFocus', () => {
  it('maps each archetype to a season', () => {
    expect(deriveSeasonalFocus('Architect')).toBe('Preparing');
    expect(deriveSeasonalFocus('Alchemist')).toBe('Building');
    expect(deriveSeasonalFocus('Sentinel')).toBe('Stabilising');
    expect(deriveSeasonalFocus('Tide')).toBe('Recovering');
  });
});

describe('deriveMovementBaseline', () => {
  it('reads movement from the routine text', () => {
    expect(deriveMovementBaseline('gym then shower')).toBe('regular');
    expect(deriveMovementBaseline('a short walk and coffee')).toBe('occasional');
    expect(deriveMovementBaseline('coffee and emails')).toBe('rare');
  });
  it('defaults to occasional when routine is unknown', () => {
    expect(deriveMovementBaseline(null)).toBe('occasional');
  });
});

describe('deriveAvailableMinutes', () => {
  it('maps the Q15 bucket to minutes', () => {
    expect(deriveAvailableMinutes('under_30')).toBe(25);
    expect(deriveAvailableMinutes('30_60')).toBe(45);
    expect(deriveAvailableMinutes('60_90')).toBe(75);
    expect(deriveAvailableMinutes('over_90')).toBe(120);
    expect(deriveAvailableMinutes(null)).toBe(30);
  });
});

describe('ONBOARDING_DEFAULTS', () => {
  it('keeps the rule engine functional with calm defaults', () => {
    expect(ONBOARDING_DEFAULTS).toEqual({
      complexityTolerance: 'simple',
      needsRationale: true,
      sensoryStyle: 'quiet',
      overwhelmStyle: 'reduction',
    });
  });
});
