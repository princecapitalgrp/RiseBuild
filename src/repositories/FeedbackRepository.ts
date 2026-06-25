import { encryptedStorage } from '../storage/mmkv';
import { FEEDBACK_PREFIX } from '../storage/keys';

export type FeedbackRecord = {
  schemaVersion: '1.0';
  id: string;
  category: 'bug' | 'confusing' | 'useful' | 'other';
  message: string;
  createdAt: string;
};

class FeedbackRepository {
  saveFeedback(input: Omit<FeedbackRecord, 'schemaVersion' | 'id' | 'createdAt'>): FeedbackRecord {
    const record: FeedbackRecord = {
      schemaVersion: '1.0',
      id: `${Date.now()}`,
      category: input.category,
      message: input.message.trim(),
      createdAt: new Date().toISOString(),
    };

    encryptedStorage.set(`${FEEDBACK_PREFIX}${record.id}`, JSON.stringify(record));
    return record;
  }
}

export const feedbackRepository = new FeedbackRepository();
