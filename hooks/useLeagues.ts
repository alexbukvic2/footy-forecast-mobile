import {
  createLeague,
  deleteLeague,
  getLeague,
  getLeagueGroupPredictions,
  getLeagueLeaderboard,
  getLeaguePlayoffPredictions,
  getLeagueScorePredictions,
  joinLeague,
  leaveLeague,
  listLeagues,
  type LeagueFixtureViewResponse,
  type LeagueGroupPredictions,
  type LeaguePlayoffPredictions,
} from '@/api/leagues';
import type { components } from '@/types/api';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type UseQueryOptions } from '@tanstack/react-query';

type LeagueListItem = components['schemas']['LeagueListItem'];
type LeagueDetail = components['schemas']['LeagueDetail'];
type LeaderboardEntry = components['schemas']['LeaderboardEntry'];

export function useLeagues(options?: Pick<UseQueryOptions<LeagueListItem[]>, 'enabled'>) {
  return useQuery({
    queryKey: ['leagues'],
    queryFn: listLeagues,
    ...options,
  });
}

export function useCreateLeague() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createLeague,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['leagues'] });
    },
  });
}

export function useJoinLeague() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => joinLeague(code),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['leagues'] });
    },
  });
}

export function useDeleteLeague() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteLeague,
    onSuccess: (_data, id) => {
      qc.setQueryData<LeagueListItem[]>(
        ['leagues'],
        (prev) => prev?.filter((l) => l.id !== id) ?? [],
      );
      qc.removeQueries({ queryKey: ['leagues', id] });
    },
  });
}

export function useLeaveLeague() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leagueId, userId }: { leagueId: string; userId: string }) =>
      leaveLeague(leagueId, userId),
    onSuccess: (_data, { leagueId }) => {
      qc.setQueryData<LeagueListItem[]>(
        ['leagues'],
        (prev) => prev?.filter((l) => l.id !== leagueId) ?? [],
      );
      qc.removeQueries({ queryKey: ['leagues', leagueId] });
    },
  });
}

export function useLeagueDetail(id: string) {
  return useQuery({
    queryKey: ['leagues', id],
    queryFn: () => getLeague(id),
  });
}

export function useLeagueLeaderboard(leagueId: string) {
  return useQuery({
    queryKey: ['leagues', leagueId, 'leaderboard'],
    queryFn: () => getLeagueLeaderboard(leagueId),
    enabled: leagueId !== '',
    refetchInterval: 60_000,
  });
}

interface LeaguePredictionsPageParam {
  n: number;
  skip: number;
}

export function useLeagueScorePredictions(leagueId: string) {
  return useInfiniteQuery<
    LeagueFixtureViewResponse[],
    Error,
    InfiniteData<LeagueFixtureViewResponse[]>,
    ['leagues', string, 'predictions'],
    LeaguePredictionsPageParam
  >({
    queryKey: ['leagues', leagueId, 'predictions'],
    enabled: leagueId !== '',
    refetchInterval: 60_000,
    initialPageParam: { n: 2, skip: 0 },
    queryFn: ({ pageParam }) =>
      getLeagueScorePredictions(leagueId, { n: pageParam.n, skip: pageParam.skip }),
    getNextPageParam: (lastPage, _allPages, lastPageParam) => {
      if (lastPage.length === 0) {
        return undefined;
      }

      return {
        n: 1,
        skip: lastPageParam.skip + lastPageParam.n,
      };
    },
  });
}

export function useLeagueGroupPredictions(leagueId: string, group: string) {
  return useQuery({
    queryKey: ['leagues', leagueId, 'group-predictions', group],
    queryFn: () => getLeagueGroupPredictions(leagueId, group),
    enabled: leagueId !== '' && group !== '',
    refetchInterval: 60_000,
  });
}

export function useLeaguePlayoffPredictions(leagueId: string) {
  return useQuery({
    queryKey: ['leagues', leagueId, 'playoff-predictions'],
    queryFn: () => getLeaguePlayoffPredictions(leagueId),
    enabled: leagueId !== '',
    refetchInterval: 60_000,
  });
}

export type { LeaderboardEntry, LeagueDetail, LeagueFixtureViewResponse, LeagueGroupPredictions, LeagueListItem, LeaguePlayoffPredictions };

