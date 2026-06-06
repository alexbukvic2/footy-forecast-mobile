import { useState } from 'react';
import { View, TextInput, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WarmTopGlow } from '@/components/WarmTopGlow';
import { router } from 'expo-router';
import { Text } from '@/components/ui';
import { useCurrentUser, useCompleteProfile } from '@/hooks/useCurrentUser';
import { ApiError } from '@/api/client';
import type { components } from '@/types/api';

type ErrorResponse = components['schemas']['ErrorResponse'];

export default function CompleteProfileScreen() {
  const { data: currentUser } = useCurrentUser();
  const [displayName, setDisplayName] = useState(currentUser?.display_name ?? '');

  const { mutate: submitProfile, isPending, error } = useCompleteProfile();

  const errorMessage = (() => {
    if (!error) return null;
    if (error instanceof ApiError && error.status === 400) {
      const body = error.body as ErrorResponse | undefined;
      return body?.error ?? 'Invalid display name.';
    }
    return 'Something went wrong. Please try again.';
  })();

  const canSubmit = displayName.trim().length > 0 && !isPending;

  function handleSubmit() {
    if (!canSubmit) return;
    submitProfile(displayName.trim(), {
      onSuccess: () => {
        router.replace('/(tabs)');
      },
    });
  }

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar style="light" />
      <WarmTopGlow />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <View className="flex-1 px-6 justify-center">
          <Text className="font-mono text-eyebrow uppercase text-brand-500 tracking-widest">
            WELCOME
          </Text>
          <Text className="mt-3 font-display font-bold text-ink leading-tight" style={{ fontSize: 36 }}>
            {"Choose your\ndisplay name."}
          </Text>
          <Text className="mt-3 text-[14px] leading-relaxed text-ink-muted max-w-[300px]">
            {"This is how you'll appear on leaderboards and to other players."}
          </Text>

          <View className="mt-7">
            <Text className="font-mono text-eyebrow uppercase text-ink-muted mb-1.5">DISPLAY NAME</Text>
            <View
              className="rounded-card bg-surface-raised h-14 px-4 flex-row items-center"
              style={{ borderWidth: 1, borderColor: displayName.length > 0 ? '#D86B3D' : 'rgba(245,232,210,0.08)' }}
            >
              <TextInput
                value={displayName}
                onChangeText={(v) => setDisplayName(v.slice(0, 32))}
                onSubmitEditing={handleSubmit}
                placeholder="Your name"
                placeholderTextColor="rgba(245,232,210,0.35)"
                returnKeyType="done"
                className="flex-1 text-ink text-[16px]"
                style={{ fontFamily: undefined }}
                autoFocus
                autoCapitalize="words"
                autoCorrect={false}
              />
              <Text className="font-mono text-[11px] text-ink-dim">
                {displayName.length}/32
              </Text>
            </View>

            {errorMessage !== null && (
              <View className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3">
                <Text className="text-[12.5px] text-danger">{errorMessage}</Text>
              </View>
            )}
          </View>
        </View>

        <View className="px-5 pb-10">
          <Pressable
            onPress={handleSubmit}
            disabled={!canSubmit}
            accessibilityRole="button"
            accessibilityLabel="Continue"
            className={`w-full h-14 rounded-pill bg-brand-500 items-center justify-center ${!canSubmit ? 'opacity-40' : ''}`}
            style={{ shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 18, elevation: 6 }}
          >
            <Text className="font-semibold text-[15px] text-ink-invert">
              {isPending ? 'Saving…' : 'Continue'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
