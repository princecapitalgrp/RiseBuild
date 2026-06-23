/**
 * src/components/background/useAmbientDrift.ts
 *
 * The "living light". One reanimated clock drives a single 0→1 phase value the
 * LivingBackground reads to nudge the sun and flares along slow sinusoids.
 *
 * Cost is one shared value animating on the UI thread — no per-frame JS, no
 * per-flare timers. Phase is staggered per flare inside the renderer so the
 * chain doesn't move in lockstep.
 *
 * Accessibility: when Reduce Motion is on, the clock never starts and phase
 * stays at 0 — the static composition. This is the shipped a11y path.
 */

import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import {
  cancelAnimation,
  Easing,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

export interface AmbientDrift {
  /** 0→1 looping phase. Multiply by 2π for a full sine cycle. */
  phase: SharedValue<number>;
}

/**
 * @param periodMs one full breath of the slowest source; the base cadence.
 */
export function useAmbientDrift(periodMs: number): AmbientDrift {
  const phase = useSharedValue(0);

  useEffect(() => {
    let cancelled = false;

    AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (cancelled || reduceMotion) return;
      phase.value = withRepeat(
        withTiming(1, { duration: periodMs, easing: Easing.inOut(Easing.sin) }),
        -1, // forever
        true, // reverse each cycle → smooth breathing, no jump at the seam
      );
    });

    // Honor live Reduce Motion changes: freeze if the user turns it on.
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (reduceMotion) => {
        if (reduceMotion) {
          cancelAnimation(phase);
          phase.value = 0;
        } else {
          phase.value = withRepeat(
            withTiming(1, { duration: periodMs, easing: Easing.inOut(Easing.sin) }),
            -1,
            true,
          );
        }
      },
    );

    return () => {
      cancelled = true;
      cancelAnimation(phase);
      sub.remove();
    };
  }, [periodMs, phase]);

  return { phase };
}
