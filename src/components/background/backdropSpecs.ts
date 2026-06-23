/**
 * src/components/background/backdropSpecs.ts
 *
 * The six locked Charcoal Sun state identities — as data, not JSX.
 *
 * Each OperatingMode (plus the future-only FLOW) maps to a BackdropSpec the
 * LivingBackground renderer paints with Skia primitives. State difference is
 * carried entirely by sun position / size / visibility / colour family and the
 * overall brightness of the wash — never by changing the renderer.
 *
 * Coordinates are FRACTIONS of screen dimensions, so the composition is
 * resolution-independent:
 *   - Flare/Wash x, cx       → fraction of screen WIDTH   (0 = left, 1 = right)
 *   - Flare/Wash y, cy       → fraction of screen HEIGHT  (0 = top,  1 = bottom)
 *   - Flare r, Wash rx       → radius as fraction of screen WIDTH
 *   - Wash ry                → radius as fraction of screen HEIGHT
 *   - HorizonBand.height     → fraction of screen HEIGHT
 *
 * Canonical art reference: .preview/living-background/index.html
 * Final per-device tuning happens against that preview; these are the port.
 */

import type { OperatingMode } from '../../../domain/types';

// FLOW is render-only (future/theoretical). It is deliberately NOT part of the
// domain OperatingMode union — the app never selects it in Block 1.
export type StateKey = OperatingMode | 'FLOW';

export interface RadialStop {
  /** 0..1 along the gradient radius. */
  offset: number;
  /** rgba()/hex string — alpha included. */
  color: string;
}

/** A circular radial light source (sun or a flare-chain star). */
export interface Flare {
  x: number;
  y: number;
  r: number;
  stops: RadialStop[];
  opacity: number;
}

/** The always-on ambient wash. Elliptical (rx of width, ry of height). */
export interface Wash {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  stops: RadialStop[];
}

/** OVERWHELM only — the sun is present but obstructed. */
export interface Haze {
  /** Flat full-screen darkening veil. */
  veil: string;
  /** Soft horizontal band sweeping across the sun. */
  bandColor: string;
  /** Skia blur sigma applied to the band. */
  bandBlur: number;
}

/** RECOVERY only — a dark band the low sun is partially sunk behind. */
export interface HorizonBand {
  height: number;
  color: string;
}

/** Subtle ambient drift — the "living light". */
export interface Drift {
  /** Peak horizontal travel, fraction of screen width. */
  ampX: number;
  /** Peak vertical travel, fraction of screen height. */
  ampY: number;
  /** Peak opacity swing, added/subtracted from base. */
  ampOpacity: number;
  /** One full breath, milliseconds. */
  periodMs: number;
}

export interface BackdropSpec {
  /** Base fill behind everything. Deep charcoal for the 5 dark states; light for FLOW. */
  base: string;
  wash: Wash;
  sun: Flare;
  chain: Flare[];
  haze: Haze | null;
  horizonBand: HorizonBand | null;
  drift: Drift;
}

const DEEP_CHARCOAL = '#1F1A16';

export const backdropSpecs: Record<StateKey, BackdropSpec> = {
  // ── RECOVERY ── small low-left coral sun, half-sunk behind a dark horizon; dim.
  RECOVERY: {
    base: '#1A1612',
    wash: {
      cx: 0.14, cy: 1.04, rx: 1.05, ry: 0.62,
      stops: [
        { offset: 0.0, color: 'rgba(196,104,94,0.40)' },
        { offset: 0.42, color: 'rgba(112,72,68,0.15)' },
        { offset: 0.66, color: 'rgba(31,26,22,0)' },
      ],
    },
    sun: {
      x: 0.21, y: 0.96, r: 0.18, opacity: 0.72,
      stops: [
        { offset: 0.0, color: '#C9776A' },
        { offset: 0.7, color: 'rgba(168,100,92,0)' },
      ],
    },
    chain: [
      { x: 0.50, y: 0.70, r: 0.057, opacity: 0.45, stops: [{ offset: 0, color: '#ECA189' }, { offset: 0.75, color: 'rgba(217,142,122,0)' }] },
      { x: 0.67, y: 0.53, r: 0.025, opacity: 0.50, stops: [{ offset: 0, color: '#F0BCA4' }, { offset: 1, color: 'rgba(240,188,164,0)' }] },
      { x: 0.79, y: 0.39, r: 0.014, opacity: 0.45, stops: [{ offset: 0, color: '#F0BCA4' }, { offset: 1, color: 'rgba(240,188,164,0)' }] },
    ],
    haze: null,
    horizonBand: { height: 0.16, color: '#1A1612' },
    drift: { ampX: 0.012, ampY: 0.016, ampOpacity: 0.05, periodMs: 12500 },
  },

  // ── FOCUS_REBUILD ── apricot sun just risen, low-left, unobscured; medium light.
  FOCUS_REBUILD: {
    base: DEEP_CHARCOAL,
    wash: {
      cx: 0.20, cy: 0.88, rx: 1.08, ry: 0.78,
      stops: [
        { offset: 0.0, color: 'rgba(240,150,88,0.52)' },
        { offset: 0.42, color: 'rgba(198,128,72,0.24)' },
        { offset: 0.74, color: 'rgba(31,26,22,0)' },
      ],
    },
    sun: {
      x: 0.29, y: 0.79, r: 0.28, opacity: 0.90,
      stops: [
        { offset: 0.0, color: '#F4A75F' },
        { offset: 0.7, color: 'rgba(236,150,82,0)' },
      ],
    },
    chain: [
      { x: 0.45, y: 0.65, r: 0.057, opacity: 0.50, stops: [{ offset: 0, color: '#F6CB9C' }, { offset: 0.74, color: 'rgba(242,201,154,0)' }] },
      { x: 0.61, y: 0.51, r: 0.025, opacity: 0.50, stops: [{ offset: 0, color: '#F8D2A8' }, { offset: 1, color: 'rgba(248,210,168,0)' }] },
      { x: 0.80, y: 0.24, r: 0.095, opacity: 0.34, stops: [{ offset: 0, color: '#E0A56A' }, { offset: 0.72, color: 'rgba(224,165,106,0)' }] },
    ],
    haze: null,
    horizonBand: null,
    drift: { ampX: 0.013, ampY: 0.015, ampOpacity: 0.05, periodMs: 11500 },
  },

  // ── STEADY_EXECUTION ── dawn-gold sun mid-sky, lower-left; bright, balanced baseline.
  STEADY_EXECUTION: {
    base: DEEP_CHARCOAL,
    wash: {
      cx: 0.16, cy: 0.64, rx: 1.12, ry: 0.90,
      stops: [
        { offset: 0.0, color: 'rgba(244,176,108,0.54)' },
        { offset: 0.42, color: 'rgba(201,165,76,0.30)' },
        { offset: 0.78, color: 'rgba(31,26,22,0)' },
      ],
    },
    sun: {
      x: 0.31, y: 0.49, r: 0.356, opacity: 0.94,
      stops: [
        { offset: 0.0, color: '#F0B468' },
        { offset: 0.40, color: '#D8A748' },
        { offset: 0.70, color: 'rgba(201,165,76,0)' },
      ],
    },
    chain: [
      { x: 0.42, y: 0.56, r: 0.068, opacity: 0.66, stops: [{ offset: 0, color: '#F9DAB1' }, { offset: 0.72, color: 'rgba(242,201,154,0)' }] },
      { x: 0.57, y: 0.42, r: 0.028, opacity: 0.60, stops: [{ offset: 0, color: '#F7D2A6' }, { offset: 1, color: 'rgba(247,210,166,0)' }] },
      { x: 0.81, y: 0.22, r: 0.133, opacity: 0.48, stops: [{ offset: 0, color: '#DCBA62' }, { offset: 0.70, color: 'rgba(201,165,76,0)' }] },
      { x: 0.95, y: 0.13, r: 0.025, opacity: 0.56, stops: [{ offset: 0, color: '#F7D2A6' }, { offset: 1, color: 'rgba(247,210,166,0)' }] },
    ],
    haze: null,
    horizonBand: null,
    drift: { ampX: 0.012, ampY: 0.014, ampOpacity: 0.045, periodMs: 11000 },
  },

  // ── HIGH_STAKES_DAY ── large champagne sun high upper-right, dominant; brightest.
  HIGH_STAKES_DAY: {
    base: DEEP_CHARCOAL,
    wash: {
      cx: 0.88, cy: 0.08, rx: 1.30, ry: 1.10,
      stops: [
        { offset: 0.0, color: 'rgba(249,228,192,0.64)' },
        { offset: 0.44, color: 'rgba(231,206,166,0.34)' },
        { offset: 0.80, color: 'rgba(31,26,22,0)' },
      ],
    },
    sun: {
      x: 0.84, y: 0.24, r: 0.47, opacity: 0.97,
      stops: [
        { offset: 0.0, color: '#FDEFD6' },
        { offset: 0.34, color: '#EFD3A0' },
        { offset: 0.66, color: 'rgba(231,206,166,0)' },
      ],
    },
    chain: [
      { x: 0.79, y: 0.36, r: 0.053, opacity: 0.58, stops: [{ offset: 0, color: '#F4DCB0' }, { offset: 1, color: 'rgba(244,220,176,0)' }] },
      { x: 0.51, y: 0.49, r: 0.025, opacity: 0.66, stops: [{ offset: 0, color: '#FFF4E3' }, { offset: 1, color: 'rgba(255,244,227,0)' }] },
      { x: 0.38, y: 0.65, r: 0.159, opacity: 0.46, stops: [{ offset: 0, color: '#E6C690' }, { offset: 0.70, color: 'rgba(226,196,150,0)' }] },
      { x: 0.20, y: 0.74, r: 0.034, opacity: 0.58, stops: [{ offset: 0, color: '#F4DCB0' }, { offset: 1, color: 'rgba(244,220,176,0)' }] },
    ],
    haze: null,
    horizonBand: null,
    drift: { ampX: 0.008, ampY: 0.010, ampOpacity: 0.04, periodMs: 13000 },
  },

  // ── OVERWHELM_CONTAINMENT ── muted bronze sun central, behind heavy haze; murky.
  OVERWHELM_CONTAINMENT: {
    base: '#1A1612',
    wash: {
      cx: 0.50, cy: 0.46, rx: 1.0, ry: 0.92,
      stops: [
        { offset: 0.0, color: 'rgba(126,108,80,0.34)' },
        { offset: 0.46, color: 'rgba(86,76,60,0.20)' },
        { offset: 0.80, color: 'rgba(26,22,18,0)' },
      ],
    },
    sun: {
      x: 0.50, y: 0.40, r: 0.27, opacity: 0.50,
      stops: [
        { offset: 0.0, color: '#A98C5C' },
        { offset: 0.68, color: 'rgba(140,112,72,0)' },
      ],
    },
    chain: [
      { x: 0.47, y: 0.56, r: 0.019, opacity: 0.40, stops: [{ offset: 0, color: '#C9A878' }, { offset: 1, color: 'rgba(201,168,120,0)' }] },
    ],
    haze: { veil: 'rgba(24,20,16,0.22)', bandColor: 'rgba(58,51,42,0.68)', bandBlur: 10 },
    horizonBand: null,
    drift: { ampX: 0.010, ampY: 0.012, ampOpacity: 0.03, periodMs: 14000 },
  },

  // ── FLOW (future) ── light screen, near-sourceless champagne + white. Graduation.
  FLOW: {
    base: '#EDE6D7',
    wash: {
      cx: 0.50, cy: 0.30, rx: 1.30, ry: 1.10,
      stops: [
        { offset: 0.0, color: 'rgba(255,252,246,0.90)' },
        { offset: 0.44, color: 'rgba(244,228,200,0.60)' },
        { offset: 0.80, color: 'rgba(237,230,215,0)' },
      ],
    },
    sun: {
      x: 0.50, y: 0.18, r: 0.30, opacity: 0.70,
      stops: [
        { offset: 0.0, color: '#FFFFFF' },
        { offset: 0.72, color: 'rgba(244,224,184,0)' },
      ],
    },
    chain: [
      { x: 0.27, y: 0.46, r: 0.017, opacity: 0.50, stops: [{ offset: 0, color: '#E8D3A8' }, { offset: 1, color: 'rgba(232,211,168,0)' }] },
    ],
    haze: null,
    horizonBand: null,
    drift: { ampX: 0.010, ampY: 0.012, ampOpacity: 0.04, periodMs: 13500 },
  },
};

// ── Dev-time integrity guard ───────────────────────────────────────────────────
// The constitution requires the ambient wash to cover >50% of the screen in every
// state. We approximate coverage by the wash radius reaching at least half the
// screen on its dominant axis. Also sanity-check there are no empty specs.
if (__DEV__) {
  (Object.keys(backdropSpecs) as StateKey[]).forEach((key) => {
    const spec = backdropSpecs[key];
    if (spec.wash.rx < 0.5 || spec.wash.ry < 0.5) {
      // eslint-disable-next-line no-console
      console.warn(
        `[LivingBackground] ${key} wash may not cover >50% (rx=${spec.wash.rx}, ry=${spec.wash.ry}).`,
      );
    }
    if (spec.wash.stops.length < 2 || spec.sun.stops.length < 2) {
      // eslint-disable-next-line no-console
      console.warn(`[LivingBackground] ${key} has an under-specified gradient.`);
    }
  });
}
