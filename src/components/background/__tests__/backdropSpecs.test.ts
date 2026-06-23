/**
 * Pure-data integrity tests for the locked Charcoal Sun state specs.
 * No Skia/RN rendering — fast, no native mocks.
 */

import { backdropSpecs, type StateKey } from '../backdropSpecs';

const DOMAIN_MODES = [
  'RECOVERY',
  'FOCUS_REBUILD',
  'STEADY_EXECUTION',
  'HIGH_STAKES_DAY',
  'OVERWHELM_CONTAINMENT',
] as const;

const ALL_KEYS: StateKey[] = [...DOMAIN_MODES, 'FLOW'];

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGBA = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(0|1|0?\.\d+))?\s*\)$/;

function isValidColor(c: string): boolean {
  return HEX.test(c) || RGBA.test(c);
}

describe('backdropSpecs', () => {
  it('defines all five operating modes plus the future-only FLOW', () => {
    expect(Object.keys(backdropSpecs).sort()).toEqual([...ALL_KEYS].sort());
  });

  it('keeps FLOW separate from the domain OperatingMode set', () => {
    // FLOW is render-only; the five domain modes must each still be present.
    DOMAIN_MODES.forEach((m) => expect(backdropSpecs[m]).toBeDefined());
    expect(backdropSpecs.FLOW).toBeDefined();
  });

  describe.each(ALL_KEYS)('%s', (key) => {
    const spec = backdropSpecs[key];

    it('wash covers >50% of the screen on both axes', () => {
      expect(spec.wash.rx).toBeGreaterThanOrEqual(0.5);
      expect(spec.wash.ry).toBeGreaterThanOrEqual(0.5);
    });

    it('wash and sun each define at least two gradient stops', () => {
      expect(spec.wash.stops.length).toBeGreaterThanOrEqual(2);
      expect(spec.sun.stops.length).toBeGreaterThanOrEqual(2);
    });

    it('every gradient stop has a valid color and an offset in [0,1]', () => {
      const allFlares = [spec.sun, ...spec.chain];
      const allStops = [...spec.wash.stops, ...allFlares.flatMap((f) => f.stops)];
      allStops.forEach((s) => {
        expect(isValidColor(s.color)).toBe(true);
        expect(s.offset).toBeGreaterThanOrEqual(0);
        expect(s.offset).toBeLessThanOrEqual(1);
      });
    });

    it('all source opacities are within [0,1]', () => {
      [spec.sun, ...spec.chain].forEach((f) => {
        expect(f.opacity).toBeGreaterThanOrEqual(0);
        expect(f.opacity).toBeLessThanOrEqual(1);
      });
    });

    it('has a positive drift period', () => {
      expect(spec.drift.periodMs).toBeGreaterThan(0);
    });
  });

  it('only RECOVERY carries a horizon band', () => {
    expect(backdropSpecs.RECOVERY.horizonBand).not.toBeNull();
    (['FOCUS_REBUILD', 'STEADY_EXECUTION', 'HIGH_STAKES_DAY', 'OVERWHELM_CONTAINMENT', 'FLOW'] as StateKey[]).forEach(
      (k) => expect(backdropSpecs[k].horizonBand).toBeNull(),
    );
  });

  it('only OVERWHELM_CONTAINMENT carries haze', () => {
    expect(backdropSpecs.OVERWHELM_CONTAINMENT.haze).not.toBeNull();
    (['RECOVERY', 'FOCUS_REBUILD', 'STEADY_EXECUTION', 'HIGH_STAKES_DAY', 'FLOW'] as StateKey[]).forEach((k) =>
      expect(backdropSpecs[k].haze).toBeNull(),
    );
  });

  it('FLOW is the only light-based state', () => {
    // Light base (high luminance) for FLOW; dark charcoal for the rest.
    expect(backdropSpecs.FLOW.base.toLowerCase()).toBe('#ede6d7');
    DOMAIN_MODES.forEach((m) => {
      expect(backdropSpecs[m].base.toLowerCase()).not.toBe('#ede6d7');
    });
  });
});
