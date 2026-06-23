# Living Background — Charcoal Sun — Design Spec

**Date:** 2026-06-23
**Status:** Approved design, ready for implementation plan
**Posture:** Lean for TestFlight. Speed over perfection. Ship the atmosphere; defer polish.

---

## 1. Goal

Replace the app's flat `backgroundColor` fills with a single full-bleed **living background** that expresses the user's `OperatingMode` as a *moment of one day's sun*. State is communicated by the sun's **position, size, visibility, and colour family** — plus overall screen **brightness** — over an always-on ambient wash that covers >50% of the screen. The light feels alive via subtle ambient drift.

This is the "living light" layer. Typography, spacing, layout, copy, and all engine/domain code are **untouched**.

## 2. Canonical visual source

`.preview/living-background/index.html` is the **canonical art reference** — the six tuned, locked compositions. All numeric values (gradient stops, sun position/size, wash origin, haze) are ported from it. The preview is a throwaway aid (gitignored), not shipped.

## 3. The six locked state identities

| State | Sun position | Size | Colour family | Brightness | Special |
|---|---|---|---|---|---|
| `RECOVERY` | deep bottom-left corner, half below horizon | small | rose-gold / soft coral | dim | tall dark horizon band clips the sun |
| `FOCUS_REBUILD` | low-left, risen clear of horizon | small-med | warm apricot | medium | unobscured |
| `STEADY_EXECUTION` | mid-sky, lower-left | medium | dawn gold (two-tone core) | bright-balanced | the everyday baseline |
| `HIGH_STAKES_DAY` | high upper-right corner, dominant | large | champagne gold (paler/cooler) | brightest | day overhead |
| `OVERWHELM_CONTAINMENT` | central, low | medium | muted bronze, desaturated | murky/darkened | heavy blurred haze sweep + faint full-screen veil — visible but unclear |
| `FLOW` *(future)* | near-sourceless, high | diffuse | champagne + soft white | light screen | inverts to a **light** base; only non-dark state |

Progression reads as one arc: **dim coral low → apricot just-risen → gold mid-sky → champagne overhead → murky bronze hazed-over → light beyond.**

`FLOW` is **not** a member of the domain `OperatingMode` union (it is future/theoretical). The component renders it when asked, but the app never selects it in Block 1.

## 4. Architecture

```
src/components/background/
├── LivingBackground.tsx     // <Canvas> renderer. Props: { mode: OperatingMode | 'FLOW'; style? }
├── backdropSpecs.ts         // BackdropSpec table — the locked art, as typed data
└── useAmbientDrift.ts       // one reanimated clock → shared drift value (reduce-motion aware)
```

`LivingBackground` is **pure presentational** — no repositories, no app state. It reads `mode`, looks up `backdropSpecs[mode]`, and renders a single `<Canvas style={StyleSheet.absoluteFill}>` containing, in z-order: light base (FLOW only) → wash → sun → flare chain → haze (where present). Renderer is generic; per-state difference lives entirely in data (Approach A — declarative backdrop-spec table).

### Rendering engine

`@shopify/react-native-skia` (chosen for true radial gradients, real Gaussian blur for the Overwhelm haze + Flow softness, and 60fps drift on the UI thread). `react-native-reanimated` is already a dependency. This is the only new package. It requires a native rebuild — acceptable since TestFlight builds are full prebuilds, not Expo Go.

## 5. Data model

```ts
type RadialStop = { offset: number; color: string };          // color includes alpha
type Flare = {
  x: number; y: number;        // center, as fraction of screen w/h (0..1, may exceed for off-screen)
  r: number;                   // radius, as fraction of screen width
  stops: RadialStop[];
  opacity: number;
};
type Haze = {
  angle: number;               // degrees, sweep direction
  stops: RadialStop[];
  blur: number;                // Skia blur sigma
  veil?: string;               // optional full-screen darkening color (Overwhelm)
} | null;

interface BackdropSpec {
  light?: string;              // FLOW: light base fill; omitted for the 5 dark states
  wash: { cx: number; cy: number; rx: number; ry: number; stops: RadialStop[] };  // rx*ry must cover >50%
  sun: Flare;
  chain: Flare[];              // diagonal flare "stars"
  haze: Haze;                  // Overwhelm only
  horizonBand?: { height: number; color: string };  // RECOVERY only
  drift: { ampX: number; ampY: number; ampOpacity: number; periodMs: number };
}

const backdropSpecs: Record<OperatingMode | 'FLOW', BackdropSpec> = { /* ported from preview */ };
```

All positions/sizes are **fractions of screen dimensions** → resolution-independent. A dev-time assertion verifies every `wash` covers >50% and all alphas are valid.

## 6. Ambient drift ("living light")

One `useAmbientDrift` hook runs a single reanimated clock. The sun and chain receive a slow sinusoidal offset:
- `ampX`/`ampY` ≈ 1–2% of screen, `ampOpacity` ≈ ±0.05, `periodMs` ≈ 9–13s, phase-staggered per flare.
- Larger suns (High-Stakes) use the low end of amplitude so motion stays calm.

**Reduce-motion:** if `AccessibilityInfo.isReduceMotionEnabled()` is true, the clock never starts — renders the static composition. This is the shipped accessibility path.

## 7. Integration (minimal)

Screens swap their flat container fill for a full-bleed layer behind a transparent scroll surface:

```tsx
<View style={{ flex: 1, backgroundColor: PaletteC.deepCharcoal }}>
  <LivingBackground mode={plan.operatingMode} />
  <ScrollView style={{ backgroundColor: 'transparent' }} contentContainerStyle={...}>
    {/* unchanged */}
  </ScrollView>
</View>
```

**Scope for this pass (lean):** wire **`PlanView`** (has `plan.operatingMode`) and **`TodayScreen`** only. Other screens keep their current fills and adopt the pattern later. No typography/spacing/layout/copy changes. Existing `rgba` cards keep working over the new backdrop (real frosted-glass is deferred — see §9).

## 8. Testing (lean)

- Unit test on `backdropSpecs`: all 6 keys present; every `wash` coverage > 0.5; all color alphas valid; `'FLOW'` is not assignable to `OperatingMode`.
- One render-smoke test per state (`<LivingBackground mode={…} />` mounts without throwing).
- Reduce-motion path renders with no running clock.

No visual-regression infra — out of scope for TestFlight.

## 9. Deferred polish (post-TestFlight roadmap — NOT in this build)

Captured so it isn't lost. Sequenced by impact:

**Tier 1 — "before it feels premium":**
1. **Real typography** — load a display serif (Newsreader/Fraunces/Tiempos-class) + clean grotesque via `expo-font`. Today `typography.ts` is all `'System'` and `TodayScreen` uses `'Georgia'`, which does not render on Android. Highest premium-impact item.
2. **Frosted-glass cards** — `expo-blur` `BlurView` over the living background (cards are currently flat `rgba`).
3. **The plan reveal** — animate check-in → plan as a "morning reveal" (light blooms, sun rises into state); doubles as the seam that hides the AI→rule-engine fallback.
4. **Generation-wait interstitial** — calm branded loading ("reading your morning…") replacing any spinner on the server call.

**Tier 2 — feel:**
5. Per-state surface tinting systematized (kicker/CTA/border follow the sun's colour family).
6. Pressed states (scale + haptic) on every tappable; full haptics pass across all screens.
7. Anti-banding film-grain overlay (2–4%) over the wash.
8. Refined tab-bar iconography (currently text-only).
9. Optional state crossfade when `OperatingMode` changes between sessions.

**Tier 3 — daily-use UX:**
10. First-run / empty states (first morning, empty History).
11. Reflection as completion moment, not a form.
12. Gentle local morning notification (privacy-native) — protects the daily-recurrence wedge.
13. Accessibility: Dynamic Type, VoiceOver labels, contrast audit on the light FLOW screen.

## 10. Changed / Unchanged ledger (deliverable, Task 4)

**Changed:**
- New `src/components/background/` module (renderer + spec table + drift hook).
- New dependency: `@shopify/react-native-skia`.
- `PlanView` + `TodayScreen` root containers: flat fill → `LivingBackground` + transparent scroll surface.

**Unchanged:**
- Typography, spacing system, layout, copy.
- All `engine/`, `domain/`, repositories, services, machines.
- The `OperatingMode` enum (FLOW is render-only, not added to the domain).
- No gamification, metrics UI, streaks, or comparisons introduced.
