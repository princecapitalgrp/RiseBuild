/**
 * src/components/onboarding/steps/scenarioConfigs.ts
 *
 * Config table for the generic ScenarioStep, keyed by machine state name.
 * Question + answer copy is VERBATIM from the recruitment Google Form — do not paraphrase.
 *
 * The six scenarios (firstFifteen, workspaceShape, complimentResponse, disruptionResponse,
 * highStakes, aheadOfSchedule) derive the archetype 2×2 (see onboardingDerivation.ts).
 */

import type { ScenarioConfig } from './ScenarioStep';

export const SCENARIO_CONFIGS: Record<string, ScenarioConfig> = {
  // Q1
  naturalTiredTime: {
    field: 'naturalTiredTime',
    stepLabel: 'Your evening',
    question: 'What time do you naturally start feeling tired at night?',
    options: [
      { value: 'before_10pm', title: 'Before 10pm' },
      { value: '10pm_midnight', title: '10pm–midnight' },
      { value: 'midnight_2am', title: 'Midnight–2am' },
      { value: 'after_2am', title: 'After 2am' },
    ],
  },

  // Q4
  firstFifteen: {
    field: 'firstFifteen',
    stepLabel: 'The first fifteen minutes',
    question: 'What is most true in the first 15 minutes after waking?',
    options: [
      { value: 'jumps_ahead', title: 'My mind jumps ahead to everything I need to do before I’ve chosen anything' },
      { value: 'needs_clear', title: 'I can focus once I start, but something has to clear first' },
      { value: 'steady', title: 'I move steadily once I begin — no real resistance' },
      { value: 'slow_heavy', title: 'I feel slow and heavy, and starting doesn’t fix it' },
    ],
  },

  // Q5
  workspaceShape: {
    field: 'workspaceShape',
    stepLabel: 'Your space at 10am',
    question: 'It’s 10am on a normal workday. Your workspace looks like:',
    options: [
      { value: 'safe_mode', title: 'One or two things open, moving slowly, like I’m in safe mode' },
      { value: 'too_many_tabs', title: 'Too many tabs, no clear thread, switching without finishing' },
      { value: 'finish_then_next', title: 'Four or five relevant things open — I finish one before the next' },
      { value: 'buzz_refresh', title: 'More open than I can count — a buzz of urgency, keep refreshing' },
    ],
  },

  // Q6
  complimentResponse: {
    field: 'complimentResponse',
    stepLabel: 'When the work lands',
    question: 'Someone gives you a specific compliment on a job well done. Your first thought is:',
    options: [
      { value: 'as_planned', title: 'The effort I put in worked exactly as I planned' },
      { value: 'glad_noticed', title: 'I’m glad they noticed — I wasn’t sure I’d met their expectations' },
      { value: 'know_better', title: 'That’s good, but I already know three ways I could have made it better' },
      { value: 'got_lucky', title: 'I got lucky with the timing or the support I had' },
    ],
  },

  // Q7
  disruptionResponse: {
    field: 'disruptionResponse',
    stepLabel: 'When the morning breaks',
    question: 'You get a calendar invite that disrupts your planned morning. Your internal response is:',
    options: [
      { value: 'protect', title: 'How do I move this or shorten it to protect what I was doing' },
      { value: 'find_later', title: 'There goes my morning — I’ll find time later' },
      { value: 'wake_earlier', title: 'I’ll wake up earlier tomorrow to get ahead of it' },
      { value: 'worth_it', title: 'I hope it’s actually worth the interruption' },
    ],
  },

  // Q8
  highStakes: {
    field: 'highStakesResponse',
    stepLabel: 'Thirty minutes before',
    question: 'You have 30 minutes before something high-stakes and you’re only 70% ready. What actually happens?',
    options: [
      { value: 'cram', title: 'I try to cram more in — re-read notes, add information' },
      { value: 'step_away', title: 'I step away from it for 10 minutes to reset' },
      { value: 'reorganize', title: 'I reorganize or reformat what I already have' },
      { value: 'distract', title: 'I find myself opening something unrelated just to get distance' },
    ],
  },

  // Q9
  aheadOfSchedule: {
    field: 'aheadAction',
    stepLabel: 'When you’re ahead',
    question: 'You finish the first three things on your list ahead of schedule. What do you do?',
    options: [
      { value: 'pull_forward', title: 'Pull the next two things from tomorrow’s list and continue' },
      { value: 'longer_break', title: 'Take a longer break' },
      { value: 'redo', title: 'Go back and spend more time on what you already finished' },
      { value: 'check_phone', title: 'Find yourself checking your phone' },
    ],
  },

  // Q11
  weightUrgency: {
    field: 'weightUrgency',
    stepLabel: 'That thing',
    question: 'That thing, right now, is:',
    options: [
      { value: '48h_actionable', title: 'Something I need to act on in the next 48 hours' },
      { value: 'unresolvable', title: 'Something I’m carrying but can’t resolve yet' },
      { value: 'small_avoided', title: 'A small task I’ve been avoiding — under 10 minutes to clear' },
      { value: 'big_untouched', title: 'Something big I won’t be touching today' },
    ],
  },

  // Q15
  availableTime: {
    field: 'availableMorningTime',
    stepLabel: 'Your morning window',
    question: 'How much time do you actually have in the morning before your first external commitment?',
    options: [
      { value: 'under_30', title: 'Under 30 minutes' },
      { value: '30_60', title: '30–60 minutes' },
      { value: '60_90', title: '60–90 minutes' },
      { value: 'over_90', title: 'More than 90 minutes' },
    ],
  },
};
