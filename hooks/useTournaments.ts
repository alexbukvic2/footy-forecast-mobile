import { useQuery } from '@tanstack/react-query';
import {
  getTournamentGroupTable,
  getTournamentOutcomes,
  listTournaments,
  type PlayerOutcome,
  type TournamentGroupTableEntry,
  type TournamentOutcomes,
} from '@/api/tournaments';

export function useTournaments() {
  return useQuery({
    queryKey: ['tournaments'],
    queryFn: listTournaments,
  });
}

export function useGroupTable(tournamentId: string | undefined) {
  return useQuery({
    queryKey: ['groupTable', tournamentId],
    queryFn: () => getTournamentGroupTable(tournamentId!),
    enabled: !!tournamentId,
  });
}

export function useTournamentOutcomes(tournamentId: string | undefined) {
  return useQuery({
    queryKey: ['tournamentOutcomes', tournamentId],
    queryFn: () => getTournamentOutcomes(tournamentId!),
    enabled: !!tournamentId,
  });
}

export type { PlayerOutcome, TournamentGroupTableEntry, TournamentOutcomes };
