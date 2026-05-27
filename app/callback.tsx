import { useEffect } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { useSession } from '@/auth/session';
import { getPkceVerifier, clearPkceVerifier } from '@/auth/storage';
import { getCognitoClientId, getDiscovery, COGNITO_REDIRECT_URI } from '@/auth/config';

// iOS: completes the auth session inside the in-app browser.
// Android: no-op (not supported), so we handle the exchange ourselves below.
WebBrowser.maybeCompleteAuthSession();

export default function Callback() {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { signIn } = useSession();

  useEffect(() => {
    if (!code) {
      router.replace('/(auth)/sign-in');
      return;
    }

    const authCode = code;
    const discovery = getDiscovery();

    async function exchange() {
      try {
        const codeVerifier = await getPkceVerifier();
        if (!codeVerifier) throw new Error('Missing PKCE verifier');

        const tokens = await AuthSession.exchangeCodeAsync(
          {
            clientId: getCognitoClientId(),
            code: authCode,
            redirectUri: COGNITO_REDIRECT_URI,
            extraParams: { code_verifier: codeVerifier },
          },
          discovery,
        );

        await clearPkceVerifier();
        await signIn({
          accessToken: tokens.accessToken,
          idToken: tokens.idToken ?? '',
          refreshToken: tokens.refreshToken ?? '',
          expiresAt: Date.now() + (tokens.expiresIn ?? 3600) * 1000,
        });
        router.replace('/(tabs)');
      } catch (e) {
        console.error('OAuth callback error:', e);
        await clearPkceVerifier();
        router.replace('/(auth)/sign-in');
      }
    }

    void exchange();
  }, [code, router, signIn]);

  return null;
}
