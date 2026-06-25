/**
 * src/components/onboarding/steps/BedTimeStep.tsx
 *
 * Expanded onboarding — usual sleep time.
 * Collects: bedTime (HH:MM string | null).
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import type { StepProps } from '../OnboardingFlow';
import { PaletteB } from '../../../design/tokens';

function isValidTime(value: string): boolean {
  const match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return false;
  const hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

export function BedTimeStep({ context, onNext, onBack }: StepProps) {
  const [bedTime, setBedTime] = useState(context.bedTime ?? '');
  const canContinue = isValidTime(bedTime);

  const handleChange = useCallback((text: string) => {
    let cleaned = text.replace(/[^0-9:]/g, '');
    if (cleaned.length === 2 && !cleaned.includes(':') && bedTime.length === 1) {
      cleaned = `${cleaned}:`;
    }
    setBedTime(cleaned);
  }, [bedTime]);

  const handleContinue = useCallback(() => {
    if (!canContinue) return;
    onNext({ bedTime: bedTime.trim() });
  }, [bedTime, canContinue, onNext]);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.stepLabel}>Your sleep rhythm</Text>
          <Text style={styles.question}>What time do you usually go to sleep?</Text>
          <Text style={styles.subtext}>
            A normal estimate is enough. This helps the morning plan respect your actual recovery window.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.fieldLabel}>Usual bedtime</Text>
          <TextInput
            style={[styles.timeInput, canContinue && styles.timeInputValid]}
            value={bedTime}
            onChangeText={handleChange}
            placeholder="23:00"
            placeholderTextColor={PaletteB.amberMist}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            returnKeyType="done"
            accessibilityLabel="Usual bedtime, format HH:MM"
          />
          <Text style={styles.fieldHint}>Format: HH:MM (24-hour)</Text>
        </View>
      </ScrollView>

      <View style={styles.nav}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={onBack}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.backLabel}>Back</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.continueButton, !canContinue && styles.continueButtonDisabled]}
          onPress={handleContinue}
          activeOpacity={canContinue ? 0.8 : 1}
          disabled={!canContinue}
          accessibilityRole="button"
          accessibilityLabel="Continue to next step"
        >
          <Text style={[styles.continueLabel, !canContinue && styles.continueLabelDisabled]}>
            Continue
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: PaletteB.warmCream,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 128,
  },
  header: {
    marginBottom: 32,
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 1.2,
    color: PaletteB.dustyOchre,
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  question: {
    fontSize: 26,
    fontWeight: '600',
    color: PaletteB.deepBrown,
    lineHeight: 34,
    marginBottom: 12,
  },
  subtext: {
    fontSize: 15,
    color: PaletteB.warmWalnut,
    lineHeight: 22,
  },
  section: {
    marginBottom: 28,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: PaletteB.deepBrown,
    marginBottom: 8,
  },
  timeInput: {
    borderWidth: 1.5,
    borderColor: PaletteB.dustyLinen,
    borderRadius: 12,
    backgroundColor: PaletteB.warmStone,
    paddingHorizontal: 18,
    paddingVertical: 16,
    fontSize: 28,
    fontWeight: '600',
    color: PaletteB.deepBrown,
    letterSpacing: 0,
  },
  timeInputValid: {
    borderColor: PaletteB.dawnGold,
  },
  fieldHint: {
    fontSize: 13,
    color: PaletteB.amberMist,
    marginTop: 8,
  },
  nav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: PaletteB.dustyLinen,
    backgroundColor: PaletteB.warmCream,
    zIndex: 10,
  },
  backButton: {
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  backLabel: {
    fontSize: 16,
    color: PaletteB.warmWalnut,
  },
  continueButton: {
    paddingVertical: 14,
    paddingHorizontal: 32,
    backgroundColor: PaletteB.dawnGold,
    borderRadius: 12,
  },
  continueButtonDisabled: {
    backgroundColor: PaletteB.dustyLinen,
  },
  continueLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: PaletteB.warmCream,
  },
  continueLabelDisabled: {
    color: PaletteB.amberMist,
  },
});
