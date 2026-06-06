import { View, ActivityIndicator, Pressable } from 'react-native';
import { Tabs, Redirect } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useLeagues } from '@/hooks/useLeagues';
import { Text } from '@/components/ui';

export default function TabsLayout() {
  const { data: leagues, isPending, isFetching, isError, refetch } = useLeagues();

  if (isPending) {
    return (
      <View className="flex-1 bg-bg items-center justify-center">
        <ActivityIndicator color="#D86B3D" />
      </View>
    );
  }

  if (isError) {
    return (
      <View className="flex-1 bg-bg items-center justify-center px-6 gap-5">
        <Text tone="muted" align="center">{"Could not load your leagues.\nCheck your connection and try again."}</Text>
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

  if (!isFetching && (leagues?.length ?? 0) === 0) {
    return <Redirect href="/(leagues)" />;
  }

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      initialRouteName="leagues"
      tabBar={(props) => {
        const route = props.state.routes[props.state.index];
        return (
          <TabBar
            active={route?.name ?? 'leagues'}
            onChange={(id) => props.navigation.navigate(id)}
          />
        );
      }}
    >
      <Tabs.Screen name="leagues" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
