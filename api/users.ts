import type { components } from '@/types/api';
import { apiFetch } from './client';

type User = components['schemas']['User'];
type UpdateProfileRequest = components['schemas']['UpdateProfileRequest'];

export async function getCurrentUser(): Promise<User> {
  return apiFetch<User>('/users/me');
}

export async function completeProfile(displayName: string): Promise<User> {
  return apiFetch<User>('/users/me', {
    method: 'PATCH',
    body: JSON.stringify({ display_name: displayName } satisfies UpdateProfileRequest),
  });
}
