/**
 * src/components/onboarding/steps/TextStep.tsx
 *
 * Generic free-text (paragraph) step for onboarding v2, parameterised by a TextConfig.
 * Drives every paragraph question (the weight, 90-day goals, morning feeling, dream
 * routine, existing routine, hardest moment) — copy verbatim from the form.
 *
 * Keyboard handling (fixes the "can't get out of the keyboard" trap):
 *   - nav lives in normal flow inside KeyboardAvoidingView, so Continue is pushed ABOVE
 *     the keyboard (not hidden behind it like an absolute-positioned bar)
 *   - an iOS input-accessory "Done" bar dismisses the keyboard
 *   - tapping the question area dismisses the keyboard too
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  StyleSheet,
  Platform,
  Keyboard,
  KeyboardAvoidingView,
  InputAccessoryView,
} from 'react-native';
import type { StepProps } from '../OnboardingFlow';
import { PaletteB } from '../../../design/tokens';
import type { OnboardingProfile } from '../../../../domain/types';

export interface TextConfig {
  field: keyof OnboardingProfile;
  stepLabel: string;
  question: string;
  placeholder: string;
  /** When true (theWeight only), a Skip link is shown and onSkip is used. */
  skippable?: boolean;
}

const ACCESSORY_ID = 'rise-textstep-accessory';

export function TextStep({
  context,
  onNext,
  onBack,
  onSkip,
  config,
}: StepProps & { onSkip?: () => void; config: TextConfig }) {
  const initial = (context[config.field] as string | null | undefined) ?? '';
  const [text, setText] = useState<string>(initial);

  const handleContinue = useCallback(() => {
    Keyboard.dismiss();
    onNext({ [config.field]: text.trim() } as Partial<OnboardingProfile>);
  }, [text, onNext, config.field]);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={styles.header}>
          <Text style={styles.stepLabel}>{config.stepLabel}</Text>
          <Text style={styles.question}>{config.question}</Text>
        </View>
      </TouchableWithoutFeedback>

      <View style={styles.body}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={config.placeholder}
          placeholderTextColor={PaletteB.amberMist}
          multiline
          textAlignVertical="top"
          inputAccessoryViewID={Platform.OS === 'ios' ? ACCESSORY_ID : undefined}
          accessibilityLabel={config.question}
        />
      </View>

      <View style={styles.nav}>
        <View style={styles.navLeft}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={onBack}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Text style={styles.backLabel}>Back</Text>
          </TouchableOpacity>
          {config.skippable && onSkip ? (
            <TouchableOpacity
              style={styles.backButton}
              onPress={onSkip}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Skip"
            >
              <Text style={styles.skipLabel}>Skip</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity
          style={styles.continueButton}
          onPress={handleContinue}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Continue"
        >
          <Text style={styles.continueLabel}>Continue</Text>
        </TouchableOpacity>
      </View>

      {Platform.OS === 'ios' ? (
        <InputAccessoryView nativeID={ACCESSORY_ID}>
          <View style={styles.accessory}>
            <TouchableOpacity onPress={Keyboard.dismiss} activeOpacity={0.7} accessibilityLabel="Done">
              <Text style={styles.accessoryDone}>Done</Text>
            </TouchableOpacity>
          </View>
        </InputAccessoryView>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PaletteB.warmCream },
  header: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 16 },
  stepLabel: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 1.2,
    color: PaletteB.dustyOchre,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  question: { fontSize: 23, fontWeight: '600', color: PaletteB.deepBrown, lineHeight: 30 },
  body: { flex: 1, paddingHorizontal: 24, paddingBottom: 12 },
  input: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: PaletteB.dustyLinen,
    borderRadius: 14,
    backgroundColor: PaletteB.warmStone,
    padding: 18,
    fontSize: 17,
    color: PaletteB.deepBrown,
    lineHeight: 24,
  },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: Platform.OS === 'ios' ? 38 : 22,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: PaletteB.dustyLinen,
    backgroundColor: PaletteB.warmCream,
  },
  navLeft: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  backButton: { paddingVertical: 10, paddingHorizontal: 4 },
  backLabel: { fontSize: 16, color: PaletteB.warmWalnut },
  skipLabel: { fontSize: 16, color: PaletteB.dustyOchre },
  continueButton: {
    paddingVertical: 14,
    paddingHorizontal: 30,
    borderRadius: 12,
    backgroundColor: PaletteB.dawnGold,
  },
  continueLabel: { fontSize: 16, fontWeight: '600', color: PaletteB.warmCream },
  accessory: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    backgroundColor: PaletteB.warmStone,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: PaletteB.dustyLinen,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  accessoryDone: { fontSize: 16, fontWeight: '600', color: PaletteB.warmWalnut },
});
