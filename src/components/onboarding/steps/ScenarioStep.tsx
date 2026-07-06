/**
 * src/components/onboarding/steps/ScenarioStep.tsx
 *
 * Generic single-select step for onboarding v2. Drives every multiple-choice question
 * (the 6 scenarios + tired-time, weight-urgency, available-time), parameterised by a
 * ScenarioConfig (see ./scenarioConfigs.ts). Single-tap confirms and auto-advances.
 *
 * Answers can be long single sentences (verbatim from the form), so options render in a
 * scroll view with natural height and `description` is optional.
 */

import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Platform } from 'react-native';
import type { StepProps } from '../OnboardingFlow';
import { PaletteB } from '../../../design/tokens';
import type { OnboardingProfile } from '../../../../domain/types';

export interface ScenarioOption {
  value: string;
  title: string;
  description?: string;
}

export interface ScenarioConfig {
  /** OnboardingProfile field this step writes. */
  field: keyof OnboardingProfile;
  stepLabel: string;
  question: string;
  options: ScenarioOption[];
}

export function ScenarioStep({
  context,
  onNext,
  onBack,
  config,
}: StepProps & { config: ScenarioConfig }) {
  const current = context[config.field] as string | undefined;
  const [selected, setSelected] = useState<string | undefined>(current);

  // Advance only on an explicit tap — never on mount. Navigating BACK mounts this step
  // with the stored answer selected (for highlight); it must NOT auto-advance forward.
  const handleSelect = useCallback((value: string) => {
    setSelected(value); // immediate visual confirmation
    setTimeout(() => {
      onNext({ [config.field]: value } as Partial<OnboardingProfile>);
    }, 180);
  }, [onNext, config.field]);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.stepLabel}>{config.stepLabel}</Text>
        <Text style={styles.question}>{config.question}</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.cards}
        showsVerticalScrollIndicator={false}
      >
        {config.options.map(({ value, title, description }) => {
          const isSelected = selected === value;
          return (
            <TouchableOpacity
              key={value}
              style={[styles.card, isSelected && styles.cardSelected]}
              onPress={() => handleSelect(value)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={title}
            >
              <Text style={[styles.cardTitle, isSelected && styles.cardTitleSelected]}>{title}</Text>
              {description ? (
                <Text style={[styles.cardDescription, isSelected && styles.cardDescriptionSelected]}>
                  {description}
                </Text>
              ) : null}
            </TouchableOpacity>
          );
        })}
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
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PaletteB.warmCream },
  header: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 18 },
  stepLabel: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 1.2,
    color: PaletteB.dustyOchre,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  question: { fontSize: 23, fontWeight: '600', color: PaletteB.deepBrown, lineHeight: 30 },
  scroll: { flex: 1 },
  cards: { paddingHorizontal: 24, paddingBottom: 100, gap: 10 },
  card: {
    padding: 18,
    borderWidth: 1.5,
    borderColor: PaletteB.dustyLinen,
    borderRadius: 14,
    backgroundColor: PaletteB.warmStone,
  },
  cardSelected: { borderColor: PaletteB.dawnGold, backgroundColor: PaletteB.warmCream },
  cardTitle: { fontSize: 16, fontWeight: '500', color: PaletteB.warmWalnut, lineHeight: 22 },
  cardTitleSelected: { color: PaletteB.deepBrown },
  cardDescription: { fontSize: 14, color: PaletteB.amberMist, lineHeight: 20, marginTop: 6 },
  cardDescriptionSelected: { color: PaletteB.warmWalnut },
  nav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 24,
    paddingBottom: Platform.OS === 'ios' ? 38 : 22,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: PaletteB.dustyLinen,
    backgroundColor: PaletteB.warmCream,
    zIndex: 10,
  },
  backButton: { paddingVertical: 10, paddingHorizontal: 4 },
  backLabel: { fontSize: 16, color: PaletteB.warmWalnut },
});
