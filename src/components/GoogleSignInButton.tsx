import React, { useEffect } from 'react';
import { Alert } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { Button } from '@/components/ui/Button';

WebBrowser.maybeCompleteAuthSession();

export const GOOGLE_CLIENT_IDS = {
  web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '',
  android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '',
};

export const isGoogleSignInConfigured = Boolean(
  GOOGLE_CLIENT_IDS.web || GOOGLE_CLIENT_IDS.ios || GOOGLE_CLIENT_IDS.android
);

/** Small wrapper used when Google OAuth client IDs are configured. */
export function GoogleSignInConfiguredButton({
  onToken,
  onError,
  disabled,
}: {
  onToken: (idToken: string) => Promise<void> | void;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  const [, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: GOOGLE_CLIENT_IDS.web || undefined,
    iosClientId: GOOGLE_CLIENT_IDS.ios || undefined,
    androidClientId: GOOGLE_CLIENT_IDS.android || undefined,
    webClientId: GOOGLE_CLIENT_IDS.web || undefined,
  });

  useEffect(() => {
    if (!response) return;
    if (response.type === 'success') {
      const idToken =
        response.params?.id_token ||
        (response as unknown as { authentication?: { idToken?: string } }).authentication?.idToken;
      if (idToken) {
        void Promise.resolve(onToken(idToken)).catch((e: any) =>
          onError(e?.message || 'Google sign in failed.')
        );
      } else {
        onError('Google did not return an ID token. Check your Google OAuth configuration.');
      }
    } else if (response.type === 'error') {
      onError(response.error?.message || 'Google sign in failed.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  return (
    <Button
      variant="outline"
      onPress={() => {
        void promptAsync();
      }}
      disabled={disabled}
      fullWidth
    >
      Continue with Google
    </Button>
  );
}

/** Shows a clear setup message when Google OAuth client IDs are missing. */
export function GoogleSignInUnconfiguredButton() {
  return (
    <Button
      variant="outline"
      fullWidth
      onPress={() =>
        Alert.alert(
          'Google sign-in not set up',
          'Add EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID (and iOS/Android client IDs) to the app environment, and GOOGLE_CLIENT_ID to the backend. Email sign-in works now.'
        )
      }
    >
      Continue with Google
    </Button>
  );
}
