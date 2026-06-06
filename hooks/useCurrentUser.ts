import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getCurrentUser, completeProfile } from '@/api/users';

export function useCurrentUser(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['currentUser'],
    queryFn: getCurrentUser,
    staleTime: 5 * 60_000,
    enabled: options?.enabled,
  });
}

export function useCompleteProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (displayName: string) => completeProfile(displayName),
    onSuccess: (user) => {
      queryClient.setQueryData(['currentUser'], user);
    },
  });
}
