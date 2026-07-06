/**
 * Rise by Solis — Agent Input Schema (Zod)
 *
 * Privacy contract enforced at schema level:
 *   - No raw user-authored text (no q9_the_weight / named weight)
 *   - weight_category is the categorical classification, never verbatim text
 *   - All archetype-signal fields are behavioral descriptors, not free text
 *
 * Matches the structured onboarding payload sent from PlanGenerationService
 * to /api/generate-protocol.
 */

import { z } from 'zod';

// ---------------------------------------------------------------------------
// Sub-schemas
// ---------------------------------------------------------------------------

const ArchetypeSignalQ3Schema = z.enum([
  'quiet_stillness',       // phone off, lie in bed, meditate
  'immediate_movement',    // get up, workout, walk
  'check_in_externally',   // phone, messages, news
  'plan_and_prepare',      // write list, review calendar, set intentions
  'other',
]);

const ArchetypeSignalQ4Schema = z.enum([
  'clear_and_organized',   // tidy desk, clear head, ready to go
  'still_settling',        // coffee in hand, easing in, not fully there
  'already_behind',        // scrambling, late to something, reactive
  'in_flow',               // deep in a task, lost in something good
  'other',
]);

const ArchetypeSignalQ5Schema = z.enum([
  'deflect_or_minimize',   // "thanks, it was nothing"
  'acknowledge_and_move',  // take it in briefly, then continue
  'privately_proud',       // feel it deeply, don't show it
  'skeptical_or_analytical', // wonder what they actually meant
  'other',
]);

const ArchetypeSignalQ6Schema = z.enum([
  'adapt_and_reroute',     // Author / adjust the plan
  'push_through_anyway',   // Author-Push / force the original plan
  'feel_derailed',         // Protagonist / "there goes my morning"
  'go_with_it',            // Protagonist-Pull / let the disruption lead
  'other',
]);

const ArchetypeSignalQ7Schema = z.enum([
  'tighten_and_prepare',   // Push / more structure, more control
  'delay_and_avoid',       // Pull / procrastinate, avoid engagement
  'focus_intensifies',     // Push / clear and activated
  'contract_and_withdraw', // Pull / shut down, retreat
  'other',
]);

const ArchetypeSignalQ8Schema = z.enum([
  'extend_focused_work',   // Push + Author
  'creative_exploration',  // Pull + Author
  'rest_or_reset',         // Pull + Protagonist
  'get_ahead_on_tasks',    // Push + Protagonist
  'check_phone_or_relax',  // Tide signal
  'other',
]);

// existing_routine: categorical only — raw routine text must not leave device (privacy rule)
const ExistingRoutineCategorySchema = z.enum([
  'exercise_first',         // workout/run/movement already in the morning
  'meditation_or_breathwork', // mindfulness or breathing practice
  'journaling_or_writing',  // writing habit already in place
  'reading_or_learning',    // reading/study already part of morning
  'caffeine_ritual',        // specific coffee/tea sequence exists
  'cold_exposure',          // cold shower/plunge already practiced
  'prayer_or_spiritual',    // prayer or spiritual practice
  'no_screens_first',       // phone-free window already enforced
  'none',                   // no existing routine element
  'other',
]);

// hardest_moment: categorical only — raw text must not leave device (privacy rule)
const HardestMomentCategorySchema = z.enum([
  'getting_out_of_bed',         // physical activation is the barrier
  'avoiding_phone_immediately', // device boundary is the barrier
  'starting_work_or_study',     // task initiation is the barrier
  'decision_fatigue_early',     // too many choices before clarity
  'emotional_load_on_waking',   // emotional weight before the day starts
  'external_demands_immediately', // family/roommate/environment pulls immediately
  'time_pressure',              // not enough time, scramble feeling
  'physical_symptoms',          // body fatigue, pain, illness
  'motivational_void',          // the "what's the point" moment
  'other',
]);

const WeightCategorySchema = z.enum([
  'academic_pressure',
  'relationship_stress',
  'work_deadline',
  'financial_pressure',
  'health_concern',
  'family_obligation',
  'uncertainty_or_transition',
  'creative_block',
  'identity_or_direction',
  'social_pressure',
  'none',
  'other',
]);

const DesiredStateSchema = z.enum([
  'REGULATION',      // calm, regulated, less reactive
  'CLARITY',         // clearer head, focus, direction
  'MOMENTUM',        // moving, producing, building traction
  'SOVEREIGNTY',     // sense of ownership and agency over the day
  'TRANSFORMATION',  // meaningful change, breakthrough, shift
]);

// ---------------------------------------------------------------------------
// Main schema
// ---------------------------------------------------------------------------

export const AgentInputSchema = z.object({
  // --- Identity (name only — never sent as personal identifier upstream) ---
  participant_name: z.string().min(1).max(100),

  // --- Timing signals ---
  wake_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'wake_time must be HH:MM format')
    .describe('Local wake time in HH:MM 24h format'),

  bed_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional()
    .describe('Estimated bed time last night, HH:MM 24h'),

  natural_tired_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional()
    .describe('Time person naturally begins to fade, HH:MM 24h'),

  time_available_minutes: z
    .number()
    .int()
    .min(10)
    .max(240)
    .describe('Minutes available for the morning protocol'),

  post_work_workout_minutes: z
    .number()
    .int()
    .min(0)
    .max(240)
    .default(0)
    .describe('If the person workouts after work/school, duration in minutes. Caps gap at 2 if ≥ 60.'),

  sleep_minimum_hours: z
    .number()
    .min(3)
    .max(12)
    .optional()
    .describe('Hard minimum sleep hours before this person can function. Protocol must not imply earlier wake if it violates this.'),

  // --- Archetype classification signals (Q3–Q8, behavioral descriptors) ---
  q3_first_15min: ArchetypeSignalQ3Schema.describe('What person tends to do in first 15 minutes of morning'),
  q4_workspace_10am: ArchetypeSignalQ4Schema.describe('Imagined workspace state at 10am'),
  q5_compliment_response: ArchetypeSignalQ5Schema.describe('Reaction when someone compliments their work — Agency axis signal'),
  q6_disruption_response: ArchetypeSignalQ6Schema.describe('Reaction when morning plan is disrupted — Agency axis primary signal'),
  q7_high_stakes_response: ArchetypeSignalQ7Schema.describe('Response under high-stakes pressure — Pressure axis signal'),
  q8_free_time_response: ArchetypeSignalQ8Schema.describe('What person does with unexpected 30 min — Pressure axis primary signal'),

  // --- Weight signal (CATEGORICAL ONLY — raw text never leaves device) ---
  weight_category: WeightCategorySchema.describe(
    'Categorical classification of the primary pressure the person is carrying. Never verbatim text.'
  ),

  // --- Desired outcome ---
  desired_state: DesiredStateSchema.describe('The state the person wants to be in by end of morning'),

  // --- Existing routine: ENUM ONLY — raw routine text must not leave device (C2 rule) ---
  existing_routine_category: ExistingRoutineCategorySchema.optional()
    .describe(
      'Categorical classification of any existing morning routine element. Used by C2 rule: protocol must build on it, not replace it. NEVER send the raw description text.'
    ),

  // --- Hardest moment: ENUM ONLY — raw text must not leave device (C6 rule) ---
  hardest_moment_category: HardestMomentCategorySchema.optional()
    .describe(
      'Categorical classification of the person\'s hardest morning moment. Maps to Block 2 mechanism (C6 rule). NEVER send the raw description text.'
    ),

  // --- Memory context (populated after first session) ---
  memory_summary: z
    .object({
      stabilizers: z.array(z.string().max(100)).max(5).optional(),
      derailers: z.array(z.string().max(100)).max(5).optional(),
      traction_builders: z.array(z.string().max(100)).max(5).optional(),
      self_trust_threats: z.array(z.string().max(100)).max(5).optional(),
      reliable_first_moves: z.array(z.string().max(100)).max(5).optional(),
    })
    .optional()
    .describe(
      'Rolling behavioral memory from prior sessions. No verbatim text — categorized patterns only. Omit on first session.'
    ),

  // --- Session metadata ---
  session_type: z.literal('morning').default('morning'),
});

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AgentInput = z.infer<typeof AgentInputSchema>;

// ---------------------------------------------------------------------------
// Validation helper (used in the API route)
// ---------------------------------------------------------------------------

export function validateAgentInput(raw: unknown): AgentInput {
  return AgentInputSchema.parse(raw);
}

// ---------------------------------------------------------------------------
// Privacy guard (belt-and-suspenders: rejects any field containing raw weight text)
// Raw user text must never reach the server.
// ---------------------------------------------------------------------------

const FORBIDDEN_FIELDS = [
  'the_weight', 'named_weight', 'q9_weight', 'raw_weight', 'weight_text',
  'reflection_notes', 'checkin_text',
  // Catch anyone sending the raw text versions of the categorized fields
  'existing_routine', 'hardest_moment', 'goals_90_days', 'dream_self',
];

export function rejectRawText(body: Record<string, unknown>): void {
  for (const field of FORBIDDEN_FIELDS) {
    if (field in body) {
      throw new Error(`Privacy violation: field "${field}" contains raw user-authored text and must not be sent to the server.`);
    }
  }
}
