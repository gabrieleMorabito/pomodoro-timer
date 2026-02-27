import { FirebaseError } from 'firebase/app';

const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '').trim();

const firestoreEnableUrl = projectId
  ? `https://console.developers.google.com/apis/api/firestore.googleapis.com/overview?project=${encodeURIComponent(projectId)}`
  : 'https://console.developers.google.com/apis/api/firestore.googleapis.com/overview';

const normalizeMessage = (error: unknown) => {
  if (error instanceof Error && typeof error.message === 'string') return error.message.trim();
  if (typeof error === 'string') return error.trim();
  return '';
};

export const toUserFacingFirebaseError = (error: unknown, fallbackMessage: string) => {
  const rawMessage = normalizeMessage(error);

  if (error instanceof FirebaseError) {
    if (error.code === 'permission-denied') {
      return 'You do not have permission to update this task. Check Firestore rules for the signed-in user.';
    }
    if (error.code === 'unavailable') {
      return 'Firestore is temporarily unavailable. Check your connection and retry.';
    }
    if (error.code === 'failed-precondition' && /index/i.test(rawMessage)) {
      return 'This query needs a Firestore index. Create the required index in Firebase Console and retry.';
    }
  }

  if (
    /firestore\.googleapis\.com/i.test(rawMessage) &&
    /(has not been used in project|is disabled)/i.test(rawMessage)
  ) {
    return `Cloud Firestore API is disabled for this Firebase project. Enable it here, then retry: ${firestoreEnableUrl}`;
  }

  return rawMessage || fallbackMessage;
};
