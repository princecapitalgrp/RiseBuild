/**
 * src/components/onboarding/steps/textConfigs.ts
 *
 * Config table for the generic TextStep, keyed by machine state name.
 * Question copy is VERBATIM from the recruitment Google Form — do not paraphrase.
 */

import type { TextConfig } from './TextStep';

export const TEXT_CONFIGS: Record<string, TextConfig> = {
  // Q10
  theWeight: {
    field: 'theWeight',
    stepLabel: 'On your mind',
    question: 'What’s sitting in the back of your mind right now; the thing you haven’t dealt with yet?',
    placeholder: 'However you’d put it. This stays on your device.',
    skippable: true,
  },

  // Q12
  goals90Days: {
    field: 'goals90Days',
    stepLabel: 'Ninety days',
    question: 'What do you want to accomplish, and how do you want to feel, in 90 days?',
    placeholder: 'A few words or a few sentences.',
  },

  // Q13
  desiredFeeling: {
    field: 'desiredMorningFeelingText',
    stepLabel: 'Tomorrow morning',
    question: 'Tomorrow morning, when you start your day what do you want to feel?',
    placeholder: 'However you’d describe it.',
  },

  // Q14
  dreamMorningRoutine: {
    field: 'dreamMorningRoutine',
    stepLabel: 'Your dream morning',
    question: 'What does your dream-self do to start their day?',
    placeholder: 'Picture it — what happens?',
  },

  // Q16
  existingRoutine: {
    field: 'existingRoutine',
    stepLabel: 'Your current morning',
    question: 'During this time, what do you find yourself doing to get ready for the day?',
    placeholder: 'What actually happens, not the ideal.',
  },

  // Q17
  hardestMoment: {
    field: 'hardestMorningMoment',
    stepLabel: 'The hardest part',
    question: 'What is the hardest moment in that routine?',
    placeholder: 'The point where it gets hard.',
  },
};
