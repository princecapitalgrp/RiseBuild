import { z } from 'zod';

const MAX_AGENT_FIELD_LENGTH = 40;

const compactStringSchema = z.string().max(MAX_AGENT_FIELD_LENGTH);

export const AgentMemorySummarySchema = z.object({
  stabilizers: z.array(compactStringSchema),
  derailers: z.array(compactStringSchema),
  traction_builders: z.array(compactStringSchema),
  reliable_first_moves: z.array(compactStringSchema),
  high_accuracy_patterns: z.array(compactStringSchema),
  low_accuracy_patterns: z.array(compactStringSchema),
  average_follow_through: z.number(),
  average_execution_depth: z.number(),
}).strict();

export const AgentInputSchema = z.object({
  archetype: z.enum(['Architect', 'Alchemist', 'Sentinel', 'Tide']),
  operating_mode: z.enum([
    'RECOVERY',
    'FOCUS_REBUILD',
    'STEADY_EXECUTION',
    'HIGH_STAKES_DAY',
    'OVERWHELM_CONTAINMENT',
  ]),
  pulse_state: z.enum(['RUSHED', 'HEAVY', 'SCATTERED', 'NORMAL']),
  capacity: z.number().min(0).max(1),
  available_window: z.number().min(5),
  complexity_tolerance: z.enum(['layered', 'simple']),
  needs_rationale: z.boolean(),
  guidance_style: z.enum(['directive', 'invitational']),
  seasonal_focus: z.enum(['Building', 'Stabilising', 'Recovering', 'Preparing']),
  has_time_specific_weight: z.boolean(),
  weight_category: z.enum([
    'SELF_DOUBT',
    'EXTERNAL_PRESSURE',
    'RELATIONSHIP',
    'PROFESSIONAL',
    'HEALTH',
    'FINANCIAL',
    'EXISTENTIAL',
    'UNKNOWN',
  ]).nullable(),
  memory_summary: AgentMemorySummarySchema.nullable(),
  wake_target: compactStringSchema,
  preferred_duration: z.number(),
  q3_first_15min: z.enum(['jumps_ahead', 'needs_clear', 'steady', 'slow_heavy']).nullable(),
  q4_workspace_10am: z.enum(['safe_mode', 'too_many_tabs', 'finish_then_next', 'buzz_refresh']).nullable(),
  q5_compliment_response: z.enum(['as_planned', 'glad_noticed', 'know_better', 'got_lucky']).nullable(),
  q6_disruption_response: z.enum(['protect', 'find_later', 'wake_earlier', 'worth_it']).nullable(),
  q7_high_stakes_response: z.enum(['cram', 'step_away', 'reorganize', 'distract']).nullable(),
  q8_ahead_action: z.enum(['pull_forward', 'longer_break', 'redo', 'check_phone']).nullable(),
  desired_state: z.enum([
    'REGULATION',
    'CLARITY',
    'MOMENTUM',
    'SOVEREIGNTY',
    'TRANSFORMATION',
  ]).nullable(),
}).strict();

export type AgentMemorySummaryPayload = z.infer<typeof AgentMemorySummarySchema>;
export type AgentInputPayload = z.infer<typeof AgentInputSchema>;
