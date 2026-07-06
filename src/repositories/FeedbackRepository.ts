import { encryptedStorage } from '../storage/mmkv';
import { FEEDBACK_PREFIX } from '../storage/keys';

export type FeedbackRecord = {
  schemaVersion: '1.0';
  id: string;
  category: 'bug' | 'confusing' | 'useful' | 'other';
  message: string;
  delivery: 'local_only';
  status: 'stored_on_device';
  createdAt: string;
};

class FeedbackRepository {
  saveFeedback(input: Pick<FeedbackRecord, 'category' | 'message'>): FeedbackRecord {
    const record: FeedbackRecord = {
      schemaVersion: '1.0',
      id: `${Date.now()}`,
      category: input.category,
      message: input.message.trim(),
      delivery: 'local_only',
      status: 'stored_on_device',
      createdAt: new Date().toISOString(),
    };

    encryptedStorage.set(`${FEEDBACK_PREFIX}${record.id}`, JSON.stringify(record));
    return record;
  }
}

export const feedbackRepository = new FeedbackRepository();
