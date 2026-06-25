/**
 * src/screens/history/HistoryView.tsx
 *
 * Read-only view of past morning sessions. MMKV only — no Firestore reads.
 * Shows last 30 days, newest first.
 *
 * Each card shows:
 *   - Date (formatted: "Monday, 14 April")
 *   - Operating mode (human label)
 *   - Plan title
 *   - Completion indicator from ExecutionRecord
 *
 * No streak counters. No deletion from this screen.
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Colors } from '../../design/tokens';
import { planRepository } from '../../repositories/PlanRepository';
import { executionRepository } from '../../repositories/ExecutionRepository';
import type { ExecutionRecord, OperatingMode, OperatingPlan } from '../../../domain/types';

// ─── Mode labels ──────────────────────────────────────────────────────────────

const MODE_LABELS: Record<OperatingMode, string> = {
  RECOVERY:              'Recovery morning',
  FOCUS_REBUILD:         'Rebuilding focus',
  STEADY_EXECUTION:      'Clear execution',
  HIGH_STAKES_DAY:       'High-stakes morning',
  OVERWHELM_CONTAINMENT: 'Containing the load',
};

// ─── Date formatting ──────────────────────────────────────────────────────────

function formatDate(isoDate: string): string {
  // isoDate: YYYY-MM-DD
  const [year, month, day] = isoDate.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

// ─── Completion indicator ─────────────────────────────────────────────────────

function completionText(execution: ExecutionRecord | null): string {
  if (!execution) return '—';
  if (execution.sessionAbandonedAt) return 'Session ended early';
  if (execution.sessionCompleted) return ''; // checkmark shown separately
  if (execution.blocksCompleted === 0 && execution.blocksSkipped === 0) return '—';
  return `${execution.blocksCompleted} of ${execution.totalBlocks} completed`;
}

// ─── Session card ─────────────────────────────────────────────────────────────

interface SessionCardProps {
  plan: OperatingPlan;
  execution: ExecutionRecord | null;
}

function SessionCard({ plan, execution }: SessionCardProps) {
  const allDone = execution?.sessionCompleted === true;
  const abandoned = Boolean(execution?.sessionAbandonedAt);
  const partial = execution && !allDone && !abandoned &&
    (execution.blocksCompleted > 0 || execution.blocksSkipped > 0);
  const noData = !execution;
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardDate}>{formatDate(plan.date)}</Text>
      </View>

      <Text style={styles.cardMode}>{MODE_LABELS[plan.operatingMode]}</Text>
      <Text style={styles.cardTitle} numberOfLines={1}>{plan.planTitle}</Text>

      <View style={styles.cardFooter}>
        {allDone && <Text style={styles.completionCheck}>✓</Text>}
        {abandoned && (
          <Text style={styles.completionAbandoned}>Session ended early</Text>
        )}
        {partial && (
          <Text style={styles.completionPartial}>
            {execution!.blocksCompleted} of {execution!.totalBlocks} completed
          </Text>
        )}
        {noData && <Text style={styles.completionNone}>—</Text>}
      </View>
    </View>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

function loadHistory(): {
  plans: OperatingPlan[];
  executionMap: Record<string, ExecutionRecord>;
} {
  const historyPlans = planRepository.getPlanHistory(30);

  const execMap: Record<string, ExecutionRecord> = {};
  for (const plan of historyPlans) {
    const exec = executionRepository.getExecution(plan.date);
    if (exec) execMap[plan.date] = exec;
  }

  return {
    plans: historyPlans,
    executionMap: execMap,
  };
}

export function HistoryView() {
  // All data sourced from MMKV — no Firestore reads anywhere in this file
  const [{ plans, executionMap }, setHistory] = useState(loadHistory);

  useFocusEffect(
    useCallback(() => {
      setHistory(loadHistory());
    }, [])
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.heading}>Your mornings</Text>
      <Text style={styles.subheading}>Last 30 days</Text>

      {plans.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>Your first morning is waiting.</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {plans.map(plan => (
            <SessionCard
              key={plan.date}
              plan={plan}
              execution={executionMap[plan.date] ?? null}
            />
          ))}
        </View>
      )}

      <View style={styles.bottomSpacer} />
    </ScrollView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  contentContainer: {
    paddingHorizontal: 24,
    paddingTop: Platform.OS === 'ios' ? 56 : 32,
    paddingBottom: 40,
  },

  heading: {
    fontSize: 26,
    fontWeight: '600',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  subheading: {
    fontSize: 14,
    color: Colors.textMuted,
    marginBottom: 28,
  },

  list: {
    gap: 12,
  },

  // Card
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cardDate: {
    fontSize: 12,
    color: Colors.textMuted,
    letterSpacing: 0.2,
  },
  cardMode: {
    fontSize: 11,
    color: Colors.accent,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: Colors.textPrimary,
    marginBottom: 10,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  completionCheck: {
    fontSize: 14,
    color: Colors.accent,
  },
  completionPartial: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  completionAbandoned: {
    fontSize: 13,
    color: Colors.textMuted,
    fontStyle: 'italic',
  },
  completionNone: {
    fontSize: 13,
    color: Colors.textMuted,
  },

  // Empty state
  emptyState: {
    paddingTop: 60,
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: 16,
    color: Colors.textMuted,
  },

  bottomSpacer: {
    height: 40,
  },
});
