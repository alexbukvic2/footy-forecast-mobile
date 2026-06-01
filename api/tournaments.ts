import type { components } from '@/types/api';
import { apiFetch } from './client';

type Tournament = components['schemas']['Tournament'];
export type TournamentGroupTableEntry = components['schemas']['TournamentGroupTableEntry'];

export async function listTournaments(): Promise<Tournament[]> {
  const data = await apiFetch<components['schemas']['TournamentListResponse']>('/tournaments');
  return data.tournaments;
}

export async function getTournamentGroupTable(
  tournamentId: string,
): Promise<TournamentGroupTableEntry[]> {
  return apiFetch<TournamentGroupTableEntry[]>(`/tournaments/${tournamentId}/group-table`);
}

export type TournamentOutcomes = components['schemas']['TournamentOutcomes'];
export type PlayerOutcome = components['schemas']['PlayerOutcome'];

export async function getTournamentOutcomes(tournamentId: string): Promise<TournamentOutcomes> {
  return apiFetch<TournamentOutcomes>(`/tournaments/${tournamentId}/outcomes`);
}
