/**
 * src/screens/onboarding/ResumeOnboardingScreen.tsx
 *
 * Interstitial shown when OnboardingFlow detects a pending onboarding draft on
 * this device. Presented BEFORE any draft data is used — the user explicitly
 * chooses to resume it or discard it, rather than the app silently
 * fast-forwarding through someone else's (or a stale) in-progress answers.
 *
 * Rendered only while the resume decision is unresolved; a stale draft
 * (>24h old) skips this screen entirely and is auto-cleared by the caller.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { PaletteB } from '../../design/tokens';

// ─── Props ────────────────────────────────────────────────────────────────────

interface ResumeOnboardingScreenProps {
  onContinue: () => void;
  onStartFresh: () => void;
  /**
   * ISO timestamp of the last saveDraftSession() call (SessionRepository
   * .getDraftSavedAt()), or null. This screen is only reached for a draft
   * already confirmed non-stale (<24h old — see isDraftStale()), so the
   * formatted range only ever needs minutes/hours, never days.
   */
  savedAt?: string | null;
}

// ─── Time-ago formatting ────────────────────────────────────────────────────
// Bounded to <24h by isDraftStale() gating which drafts reach this screen —
// deliberately no day/week granularity, since that range is unreachable here.

function formatSavedAgo(savedAt: string | null | undefined): string | null {
  if (!savedAt) return null;

  const savedTime = new Date(savedAt).getTime();
  if (Number.isNaN(savedTime)) return null;

  const diffMs = Date.now() - savedTime;
  if (diffMs < 0) return null; // clock skew — don't show a nonsensical value

  const minutes = Math.floor(diffMs / (60 * 1000));
  if (minutes < 1) return 'Last saved less than a minute ago.';
  if (minutes === 1) return 'Last saved 1 minute ago.';
  if (minutes < 60) return `Last saved ${minutes} minutes ago.`;

  const hours = Math.floor(minutes / 60);
  return hours === 1 ? 'Last saved 1 hour ago.' : `Last saved ${hours} hours ago.`;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function ResumeOnboardingScreen({ onContinue, onStartFresh, savedAt }: ResumeOnboardingScreenProps) {
  const savedAgoLabel = formatSavedAgo(savedAt);

  return (
    <View style={styles.root}>
      <View style={styles.content}>
        <Text style={styles.title}>We found a morning setup in progress.</Text>
        <Text style={styles.subtitle}>
          Continue where you left off, or start fresh?
        </Text>
        {savedAgoLabel ? <Text style={styles.savedAgo}>{savedAgoLabel}</Text> : null}
      </View>

      <View style={styles.buttons}>
        <TouchableOpacity
          style={[styles.button, styles.continueButton]}
          onPress={onContinue}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Continue where you left off"
        >
          <Text style={styles.continueLabel}>Continue where you left off</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.freshButton]}
          onPress={onStartFresh}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Start fresh"
        >
          <Text style={styles.freshLabel}>Start fresh</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PaletteB.warmCream,
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingTop: Platform.OS === 'ios' ? 96 : 64,
    paddingBottom: 44,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: PaletteB.richCharcoal,
    lineHeight: 34,
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 16,
    color: PaletteB.warmWalnut,
    lineHeight: 23,
  },
  savedAgo: {
    fontSize: 13,
    color: PaletteB.dustyOchre,
    marginTop: 16,
  },
  buttons: {
    gap: 12,
  },
  button: {
    height: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueButton: {
    backgroundColor: PaletteB.dawnGold,
  },
  continueLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: PaletteB.richCharcoal,
  },
  freshButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: PaletteB.amberMist,
  },
  freshLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: PaletteB.warmWalnut,
  },
});
