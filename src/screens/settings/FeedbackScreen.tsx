import { useState } from 'react';
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Colors } from '../../design/tokens';
import {
  feedbackRepository,
  type FeedbackRecord,
} from '../../repositories/FeedbackRepository';
import { localAnalyticsService } from '../../services/LocalAnalyticsService';

const categories: FeedbackRecord['category'][] = ['bug', 'confusing', 'useful', 'other'];

export function FeedbackScreen() {
  const router = useRouter();
  const [category, setCategory] = useState<FeedbackRecord['category']>('bug');
  const [message, setMessage] = useState('');

  const canSubmit = message.trim().length >= 3;

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Send feedback</Text>

      <View style={styles.categoryRow}>
        {categories.map(item => (
          <TouchableOpacity
            key={item}
            style={[styles.category, category === item && styles.categorySelected]}
            onPress={() => setCategory(item)}
            accessibilityRole="button"
            accessibilityState={{ selected: category === item }}
          >
            <Text style={styles.categoryText}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        style={styles.input}
        value={message}
        onChangeText={setMessage}
        placeholder="What should we know?"
        placeholderTextColor={Colors.textMuted}
        multiline
        textAlignVertical="top"
      />

      <TouchableOpacity
        style={[styles.submit, !canSubmit && styles.submitDisabled]}
        disabled={!canSubmit}
        onPress={() => {
          const record = feedbackRepository.saveFeedback({ category, message });
          localAnalyticsService.record('feedback_saved', {
            category,
            messageLength: message.trim().length,
            delivery: record.delivery,
            status: record.status,
          });
          Alert.alert(
            'Feedback saved on this device',
            'It is not uploaded automatically. Share TestFlight notes separately if you want it reviewed outside this device.',
            [{ text: 'Done', onPress: () => router.back() }],
          );
        }}
        accessibilityRole="button"
      >
        <Text style={styles.submitText}>Save feedback</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 24,
    paddingTop: 64,
  },
  heading: {
    color: Colors.textPrimary,
    fontSize: 28,
    fontWeight: '600',
    marginBottom: 24,
  },
  categoryRow: {
    gap: 10,
    marginBottom: 20,
  },
  category: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 14,
  },
  categorySelected: {
    borderColor: Colors.accent,
  },
  categoryText: {
    color: Colors.textPrimary,
    fontSize: 15,
    textTransform: 'capitalize',
  },
  input: {
    minHeight: 160,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 14,
    color: Colors.textPrimary,
    fontSize: 15,
    lineHeight: 22,
  },
  submit: {
    marginTop: 20,
    backgroundColor: Colors.accent,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  submitDisabled: {
    opacity: 0.35,
  },
  submitText: {
    color: Colors.background,
    fontSize: 16,
    fontWeight: '600',
  },
});
