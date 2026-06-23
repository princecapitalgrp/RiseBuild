/**
 * src/components/background/LivingBackground.tsx
 *
 * Full-bleed Charcoal Sun backdrop. A single Skia <Canvas> that paints the
 * BackdropSpec for the given OperatingMode (plus the future-only FLOW):
 *
 *   base fill → ambient wash → sun → flare chain → haze → horizon band → veil
 *
 * Pure presentational. No app state, no repositories. The sun and flares
 * breathe via one shared drift phase (UI thread); the wash stays still so the
 * light feels anchored. Reduce Motion freezes everything to the static art.
 *
 * Mount it full-bleed behind a transparent scroll surface:
 *   <View style={{ flex: 1, backgroundColor: PaletteC.deepCharcoal }}>
 *     <LivingBackground mode={plan.operatingMode} />
 *     <ScrollView style={{ backgroundColor: 'transparent' }}>…</ScrollView>
 *   </View>
 */

import React from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  Canvas,
  Circle,
  Fill,
  Group,
  LinearGradient,
  RadialGradient,
  Rect,
  vec,
  Blur,
} from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { backdropSpecs, type Flare, type StateKey, type Wash, type Drift } from './backdropSpecs';
import { useAmbientDrift } from './useAmbientDrift';

interface LivingBackgroundProps {
  mode: StateKey;
  style?: StyleProp<ViewStyle>;
}

// ── Ambient wash (still, elliptical) ───────────────────────────────────────────

function WashLayer({ wash, w, h }: { wash: Wash; w: number; h: number }) {
  const cx = wash.cx * w;
  const cy = wash.cy * h;
  const r = wash.rx * w;
  const scaleY = (wash.ry * h) / r; // squash the circular gradient into an ellipse
  const colors = wash.stops.map((s) => s.color);
  const positions = wash.stops.map((s) => s.offset);
  return (
    <Group origin={vec(cx, cy)} transform={[{ scaleY }]}>
      {/* oversized so the squashed rect still covers the screen */}
      <Rect x={-w} y={-h} width={3 * w} height={3 * h}>
        <RadialGradient c={vec(cx, cy)} r={r} colors={colors} positions={positions} />
      </Rect>
    </Group>
  );
}

// ── A drifting radial source (sun or chain star) ───────────────────────────────

function DriftingFlare({
  flare,
  phase,
  drift,
  w,
  h,
  phaseOffset,
}: {
  flare: Flare;
  phase: SharedValue<number>;
  drift: Drift;
  w: number;
  h: number;
  phaseOffset: number;
}) {
  const cx0 = flare.x * w;
  const cy0 = flare.y * h;
  const r = flare.r * w;
  const ampX = drift.ampX * w;
  const ampY = drift.ampY * h;

  const center = useDerivedValue(() => {
    const a = phase.value * Math.PI * 2 + phaseOffset;
    return vec(cx0 + Math.sin(a) * ampX, cy0 + Math.cos(a) * ampY);
  });

  const opacity = useDerivedValue(() => {
    const a = phase.value * Math.PI * 2 + phaseOffset;
    const o = flare.opacity + Math.sin(a) * drift.ampOpacity;
    return o < 0 ? 0 : o > 1 ? 1 : o;
  });

  const colors = flare.stops.map((s) => s.color);
  const positions = flare.stops.map((s) => s.offset);

  return (
    <Group opacity={opacity}>
      <Circle c={center} r={r}>
        <RadialGradient c={center} r={r} colors={colors} positions={positions} />
      </Circle>
    </Group>
  );
}

// ── Renderer ───────────────────────────────────────────────────────────────────

export function LivingBackground({ mode, style }: LivingBackgroundProps) {
  const { width: w, height: h } = useWindowDimensions();
  const spec = backdropSpecs[mode];
  const { phase } = useAmbientDrift(spec.drift.periodMs);

  return (
    <View
      style={[StyleSheet.absoluteFill, style]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Canvas style={StyleSheet.absoluteFill}>
        {/* Base */}
        <Fill color={spec.base} />

        {/* Ambient wash — always >50% coverage, anchored (no drift) */}
        <WashLayer wash={spec.wash} w={w} h={h} />

        {/* Sun */}
        <DriftingFlare flare={spec.sun} phase={phase} drift={spec.drift} w={w} h={h} phaseOffset={0} />

        {/* Flare chain — staggered phase so it doesn't move in lockstep */}
        {spec.chain.map((flare, i) => (
          <DriftingFlare
            key={i}
            flare={flare}
            phase={phase}
            drift={spec.drift}
            w={w}
            h={h}
            phaseOffset={(i + 1) * 1.3}
          />
        ))}

        {/* Haze — OVERWHELM only: a blurred band across the sun + a darkening veil */}
        {spec.haze && (
          <>
            <Rect x={0} y={h * 0.18} width={w} height={h * 0.5}>
              <LinearGradient
                start={vec(0, h * 0.18)}
                end={vec(0, h * 0.68)}
                colors={['rgba(58,51,42,0)', spec.haze.bandColor, 'rgba(58,51,42,0)']}
                positions={[0, 0.5, 1]}
              />
              <Blur blur={spec.haze.bandBlur} />
            </Rect>
            <Fill color={spec.haze.veil} />
          </>
        )}

        {/* Horizon band — RECOVERY only: a dark band the low sun is sunk behind */}
        {spec.horizonBand && (
          <Rect x={0} y={h - spec.horizonBand.height * h} width={w} height={spec.horizonBand.height * h}>
            <LinearGradient
              start={vec(0, h)}
              end={vec(0, h - spec.horizonBand.height * h)}
              colors={[spec.horizonBand.color, spec.horizonBand.color, 'rgba(26,22,18,0)']}
              positions={[0, 0.36, 1]}
            />
          </Rect>
        )}
      </Canvas>
    </View>
  );
}
