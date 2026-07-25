jest.mock('../../repositories/SessionRepository', () => ({
  sessionRepository: {
    hasPendingOnboarding: jest.fn(),
    isDraftStale: jest.fn(),
    getDraftSession: jest.fn(),
    getCurrentOnboardingStep: jest.fn(),
    setCurrentOnboardingStep: jest.fn(),
    clearDraftSession: jest.fn(),
    getDraftSavedAt: jest.fn(() => null),
  },
}));

jest.mock('../../repositories/ProfileRepository', () => ({
  profileRepository: {
    saveOnboardingProfile: jest.fn(),
    getOnboardingProfile: jest.fn(() => null),
    getUserProfile: jest.fn(() => null),
  },
}));

// AuthGateScreen pulls in Firebase auth / notifications / analytics — irrelevant
// to this test (the resume decision is resolved long before that state) and
// not safe to import for real under Jest. Stub the whole module.
jest.mock('../../screens/onboarding/AuthGateScreen', () => ({
  AuthGateScreen: () => null,
}));

import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react-native';
import { OnboardingFlow } from './OnboardingFlow';

const { sessionRepository } = require('../../repositories/SessionRepository');

const RESUME_PROMPT = /found a morning setup in progress/i;

describe('OnboardingFlow — resume-draft interstitial', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows the resume interstitial instead of silently fast-forwarding when a pending, non-stale draft exists', () => {
    sessionRepository.hasPendingOnboarding.mockReturnValue(true);
    sessionRepository.isDraftStale.mockReturnValue(false);

    render(<OnboardingFlow />);

    expect(screen.getByText(RESUME_PROMPT)).toBeTruthy();
    // Must not have touched the draft content/step — no silent auto-resume.
    expect(sessionRepository.getDraftSession).not.toHaveBeenCalled();
    expect(sessionRepository.getCurrentOnboardingStep).not.toHaveBeenCalled();
    expect(sessionRepository.clearDraftSession).not.toHaveBeenCalled();
  });

  it('shows how long ago the draft was last saved', () => {
    sessionRepository.hasPendingOnboarding.mockReturnValue(true);
    sessionRepository.isDraftStale.mockReturnValue(false);
    sessionRepository.getDraftSavedAt.mockReturnValue(
      new Date(Date.now() - 42 * 60 * 1000).toISOString(),
    );

    render(<OnboardingFlow />);

    expect(screen.getByText('Last saved 42 minutes ago.')).toBeTruthy();
  });

  it('"Continue where you left off" preserves the existing fast-forward behavior', () => {
    sessionRepository.hasPendingOnboarding.mockReturnValue(true);
    sessionRepository.isDraftStale.mockReturnValue(false);
    sessionRepository.getDraftSession.mockReturnValue({ naturalTiredTime: 'wired' });
    sessionRepository.getCurrentOnboardingStep.mockReturnValue(0);

    render(<OnboardingFlow />);
    fireEvent.press(screen.getByText('Continue where you left off'));

    // Same restore path as before this fix: draft + step index are read,
    // and the draft is never cleared on this path.
    expect(sessionRepository.getDraftSession).toHaveBeenCalledTimes(1);
    expect(sessionRepository.getCurrentOnboardingStep).toHaveBeenCalledTimes(1);
    expect(sessionRepository.clearDraftSession).not.toHaveBeenCalled();
    expect(screen.queryByText(RESUME_PROMPT)).toBeNull();
  });

  it('"Start fresh" clears the draft (via clearDraftSession, which deletes ONBOARDING_DRAFT_THE_WEIGHT) before proceeding', () => {
    sessionRepository.hasPendingOnboarding.mockReturnValue(true);
    sessionRepository.isDraftStale.mockReturnValue(false);

    render(<OnboardingFlow />);
    fireEvent.press(screen.getByText('Start fresh'));

    expect(sessionRepository.clearDraftSession).toHaveBeenCalledTimes(1);
    // The discarded draft's content must never be read into the new session.
    expect(sessionRepository.getDraftSession).not.toHaveBeenCalled();
    expect(screen.queryByText(RESUME_PROMPT)).toBeNull();
  });

  it('auto-clears silently (no interstitial) when the saved draft is stale', () => {
    sessionRepository.hasPendingOnboarding.mockReturnValue(true);
    sessionRepository.isDraftStale.mockReturnValue(true);

    render(<OnboardingFlow />);

    expect(screen.queryByText(RESUME_PROMPT)).toBeNull();
    expect(sessionRepository.clearDraftSession).toHaveBeenCalledTimes(1);
  });

  it('skips the interstitial entirely when there is no pending draft at all', () => {
    sessionRepository.hasPendingOnboarding.mockReturnValue(false);

    render(<OnboardingFlow />);

    expect(screen.queryByText(RESUME_PROMPT)).toBeNull();
    expect(sessionRepository.isDraftStale).not.toHaveBeenCalled();
    expect(sessionRepository.clearDraftSession).not.toHaveBeenCalled();
  });
});

export {};
