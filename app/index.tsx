import { View, ActivityIndicator, Pressable } from 'react-native';
import { Redirect } from 'expo-router';
import { useSession } from '@/auth/session';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { Text } from '@/components/ui';

export default function Index() {
  const { session, isLoading: sessionLoading } = useSession();
  const { data: user, isLoading: userLoading, isError: userError, refetch } = useCurrentUser({ enabled: !!session });

  if (sessionLoading || (session && userLoading)) {
    return (
      <View className="flex-1 bg-bg items-center justify-center">
        <ActivityIndicator color="#D86B3D" />
      </View>
    );
  }

  if (!session) return <Redirect href="/sign-in" />;

  if (userError) {
    return (
      <View className="flex-1 bg-bg items-center justify-center px-6 gap-5">
        <Text tone="muted" align="center">{"Could not connect to the server.\nCheck your connection and try again."}</Text>
        <Pressable
          onPress={() => void refetch()}
          className="px-8 py-3 rounded-pill bg-brand-500"
          accessibilityRole="button"
          accessibilityLabel="Retry"
        >
          <Text className="font-semibold text-[15px] text-ink-invert">Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (user?.status === 'pending_profile') return <Redirect href="/(auth)/complete-profile" />;
  return <Redirect href="/(tabs)" />;
}
