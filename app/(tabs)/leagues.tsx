import { ApiError } from '@/api/client';
import { Button, Text } from '@/components/ui';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import {
  useDeleteLeague,
  useLeagueGroupPredictions,
  useLeagueLeaderboard,
  useLeaguePlayoffPredictions,
  useLeagues,
  useLeagueScorePredictions,
  useLeaveLeague,
  type LeaderboardEntry,
  type LeagueFixtureViewResponse,
  type LeagueGroupPredictions,
  type LeaguePlayoffPredictions,
} from '@/hooks/useLeagues';
import {
  useGroupTable,
  useTournamentOutcomes,
  type PlayerOutcome,
  type TournamentGroupTableEntry,
} from '@/hooks/useTournaments';
import { WarmTopGlow } from '@/components/WarmTopGlow';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Hash, LogOut, Plus, Share2, Trash2 } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  SectionList,
  Share,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

// ─── Types ────────────────────────────────────────────────────────────────────

type LeagueTab = 'leaderboard' | 'matches' | 'outrights';
type OutrightsSubTab = 'groups' | 'playoffs';

interface ColumnDef {
  key: keyof LeaderboardEntry['points_breakdown'];
  label: string;
  legend: string;
}

interface LeagueItem {
  id: string;
  name: string;
  code: string;
  isAdmin: boolean;
  members: number;
  tournamentId: string;
}

interface GroupPredictionRow {
  user_id: string;
  display_name: string;
  ko1: { name: string | null; pts: number | null };
  ko2: { name: string | null; pts: number | null };
  w: { name: string | null; pts: number | null };
  top_scorer: { name: string | null; pts: number | null };
}

interface DaySection {
  title: string;
  data: LeagueFixtureViewResponse[];
}

interface PlayoffPick {
  name: string | null;
  pts: number | null;
}

interface PlayoffPredictionRow {
  user_id: string;
  display_name: string;
  sf: { picks: PlayoffPick[]; totalPts: number | null };
  gb: { picks: PlayoffPick[]; totalPts: number | null };
  ch: PlayoffPick;
  total: number;
}

type PlayoffSortKey = 'player' | 'sf' | 'gb' | 'ch' | 'pts';
type PlayoffSortDir = 'asc' | 'desc';

// ─── Column config ────────────────────────────────────────────────────────────

const BREAKDOWN_COLUMNS: ColumnDef[] = [
  { key: 'score_pts',           label: 'M',  legend: 'match scores' },
  { key: 'group_top_scorer_pts',label: 'GS', legend: 'group top scorer' },
  { key: 'group_winner_pts',    label: 'GW', legend: 'group winner' },
  { key: 'playoff_pts',         label: 'KO', legend: 'through to playoff' },
  { key: 'semifinalist_pts',    label: 'SF', legend: 'semifinalists' },
  { key: 'total_top_scorer_pts',label: 'GB', legend: 'golden boot' },
  { key: 'winner_pts',          label: 'CH', legend: 'champion' },
];

// ─── Brand atoms ──────────────────────────────────────────────────────────────


function formatDateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatGoals(goals?: number | null): string {
  return goals === null || goals === undefined ? '-' : String(goals);
}

function groupFixturesByDay(fixtures: LeagueFixtureViewResponse[]): DaySection[] {
  const map = new Map<string, LeagueFixtureViewResponse[]>();

  for (const fixture of fixtures) {
    const key = formatDateLabel(fixture.kickoff_at);
    const current = map.get(key);
    if (current) {
      current.push(fixture);
    } else {
      map.set(key, [fixture]);
    }
  }

  return Array.from(map.entries()).map(([title, data]) => ({ title, data }));
}

// ─── Confirm sheet ────────────────────────────────────────────────────────────

function ConfirmSheet({
  visible,
  eyebrow,
  title,
  body,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  eyebrow: string;
  title: string;
  body: string;
  confirmLabel: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable
        onPress={onCancel}
        className="flex-1 items-center justify-center px-4"
        style={{ backgroundColor: 'rgba(0,0,0,0.65)' }}
      >
        <Pressable onPress={() => {}} className="w-full rounded-card bg-surface-raised border border-line-strong overflow-hidden">
          <View className="px-5 pt-5 pb-4">
            <View className="flex-row items-center gap-2">
              <View className="w-1.5 h-1.5 rounded-full bg-danger" />
              <Text variant="eyebrow" tone="danger" className="tracking-widest">
                {eyebrow}
              </Text>
            </View>
            <Text variant="display" className="mt-2 leading-tight tracking-tight" style={{ fontSize: 24 }}>
              {title}
            </Text>
            <Text variant="body" tone="muted" className="mt-2 text-[13.5px] leading-relaxed">
              {body}
            </Text>
            {error !== null && (
              <Text className="mt-3 text-[12.5px] text-danger">{error}</Text>
            )}
          </View>
          <View className="px-3 pb-3 pt-1 gap-2">
            <Button
              label={busy ? `${confirmLabel.split(' ')[0]}…` : confirmLabel}
              variant="danger"
              size="md"
              fullWidth
              loading={busy}
              onPress={onConfirm}
            />
            <Button label="Cancel" variant="ghost" size="md" fullWidth onPress={onCancel} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ─── League picker ────────────────────────────────────────────────────────────

interface LeaguePickerProps {
  selectedId: string;
  onSelect: (id: string) => void;
  leagues: LeagueItem[];
  onDeleteRequest: (league: LeagueItem) => void;
  onLeaveRequest: (league: LeagueItem) => void;
}

function LeaguePicker({ selectedId, onSelect, leagues, onDeleteRequest, onLeaveRequest }: LeaguePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = leagues.find((l) => l.id === selectedId);

  const mutedIcon = 'rgba(245,232,210,0.55)';

  function handleShare(code: string, name: string) {
    void Share.share({ message: `Join my league "${name}" with code: ${code}` });
  }

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Select league"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 14,
          paddingVertical: 8,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: 'rgba(245,232,210,0.12)',
          backgroundColor: 'rgba(245,232,210,0.06)',
          alignSelf: 'flex-start',
          maxWidth: '100%',
        }}
      >
        <Text
          numberOfLines={1}
          style={{ fontSize: 14, color: '#F5E8D2', fontWeight: '600', flexShrink: 1 }}
        >
          {selected?.name ?? 'Select league'}
        </Text>
        <ChevronDown size={14} color="rgba(245,232,210,0.55)" />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}
          onPress={() => setOpen(false)}
        >
          <Pressable
            style={{
              backgroundColor: '#231B17',
              borderTopLeftRadius: 18,
              borderTopRightRadius: 18,
              paddingTop: 12,
              paddingBottom: 32,
            }}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Handle */}
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: 'rgba(245,232,210,0.15)',
                alignSelf: 'center',
                marginBottom: 16,
              }}
            />
            <Text variant="eyebrow" style={{ marginHorizontal: 20, marginBottom: 12 }}>
              Your Leagues
            </Text>

            {/* League rows */}
            {leagues.map((l) => {
              const active = l.id === selectedId;
              return (
                <View
                  key={l.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingLeft: 20,
                    paddingRight: 8,
                    paddingVertical: 6,
                    backgroundColor: active ? 'rgba(216,107,61,0.10)' : 'transparent',
                  }}
                >
                  {/* Name — tap to select */}
                  <Pressable
                    onPress={() => { onSelect(l.id); setOpen(false); }}
                    style={{ flex: 1, paddingVertical: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${l.name}`}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 15,
                        color: active ? '#D86B3D' : '#F5E8D2',
                        fontWeight: active ? '600' : '400',
                      }}
                    >
                      {l.name}
                    </Text>
                  </Pressable>

                  {/* Share */}
                  <Pressable
                    onPress={() => handleShare(l.code, l.name)}
                    accessibilityRole="button"
                    accessibilityLabel={`Share code for ${l.name}`}
                    hitSlop={8}
                    style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Share2 size={15} color={mutedIcon} strokeWidth={1.8} />
                  </Pressable>

                  {/* Delete (admin) or Leave (member) */}
                  {l.isAdmin ? (
                    <Pressable
                      onPress={() => { setOpen(false); onDeleteRequest(l); }}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${l.name}`}
                      hitSlop={8}
                      style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Trash2 size={15} color={mutedIcon} strokeWidth={1.8} />
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => { setOpen(false); onLeaveRequest(l); }}
                      accessibilityRole="button"
                      accessibilityLabel={`Leave ${l.name}`}
                      hitSlop={8}
                      style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <LogOut size={15} color={mutedIcon} strokeWidth={1.8} />
                    </Pressable>
                  )}
                </View>
              );
            })}

            {/* Divider */}
            <View
              style={{
                height: 1,
                backgroundColor: 'rgba(245,232,210,0.07)',
                marginHorizontal: 20,
                marginTop: 8,
                marginBottom: 4,
              }}
            />

            {/* Join / Create */}
            <Pressable
              onPress={() => { setOpen(false); router.push('/(leagues)/join'); }}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 13, gap: 12 }}
            >
              <Hash size={16} color={mutedIcon} strokeWidth={1.8} />
              <Text style={{ fontSize: 15, color: 'rgba(245,232,210,0.85)' }}>Join with code</Text>
            </Pressable>

            <Pressable
              onPress={() => { setOpen(false); router.push('/(leagues)/create'); }}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 13, gap: 12 }}
            >
              <Plus size={16} color={mutedIcon} strokeWidth={1.8} />
              <Text style={{ fontSize: 15, color: 'rgba(245,232,210,0.85)' }}>Create new league</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

// ─── Segmented control ────────────────────────────────────────────────────────

function BlinkingDot() {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0, { duration: 600, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [opacity]);
  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      style={[{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#ef4444', marginLeft: 4 }, animStyle]}
    />
  );
}

function SegmentedControl({
  value,
  onChange,
  hasLiveMatches,
}: {
  value: LeagueTab;
  onChange: (t: LeagueTab) => void;
  hasLiveMatches: boolean;
}) {
  const tabs: { id: LeagueTab; label: string }[] = [
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'matches',     label: 'Matches' },
    { id: 'outrights',   label: 'Outrights' },
  ];

  return (
    <View className="mx-5 mt-4 flex-row rounded-pill bg-surface-raised border border-line p-1">
      {tabs.map(({ id, label }) => {
        const active = id === value;
        return (
          <Pressable
            key={id}
            onPress={() => onChange(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            className="flex-1 items-center justify-center py-2 rounded-pill"
            style={active ? { backgroundColor: 'rgba(216,107,61,0.18)' } : undefined}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text
                className="font-mono uppercase text-[11px] tracking-[0.16em]"
                style={{ color: active ? '#D86B3D' : 'rgba(245,232,210,0.55)' }}
              >
                {label}
              </Text>
              {id === 'matches' && hasLiveMatches && <BlinkingDot />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

// ─── Leaderboard table ────────────────────────────────────────────────────────

type LeaderboardSortKey = 'player' | 'total_points' | ColumnDef['key'];

function LeaderboardTable({
  entries,
  currentUserId,
}: {
  entries: LeaderboardEntry[];
  currentUserId: string | undefined;
}) {
  const { width: screenWidth } = useWindowDimensions();
  const [sortKey, setSortKey] = useState<LeaderboardSortKey>('total_points');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  function handleSort(key: LeaderboardSortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  const visibleColumns = BREAKDOWN_COLUMNS;

  const sortedEntries = useMemo(() => {
    return [...entries].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'player') {
        cmp = a.display_name.localeCompare(b.display_name);
      } else if (sortKey === 'total_points') {
        cmp = a.total_points - b.total_points;
      } else {
        cmp = (a.points_breakdown[sortKey] ?? 0) - (b.points_breakdown[sortKey] ?? 0);
      }
      return sortDir === 'desc' ? -cmp : cmp;
    });
  }, [entries, sortKey, sortDir]);

  const legendItems = useMemo(() => {
    return [...visibleColumns, { label: 'PTS', legend: 'total points' }];
  }, [visibleColumns]);

  const RANK_W = 20;
  const STAT_W = 22;
  const PTS_W = 34;
  const GRID_GAP = 4;
  const headerBg = 'rgba(245,232,210,0.05)';
  const divider = 'rgba(245,232,210,0.07)';

  const tableWidth = Math.max(280, screenWidth - 40);
  const columnCount = 3 + visibleColumns.length; // rank + player + dynamic + pts
  const horizontalPadding = 10;
  const reservedWidth =
    RANK_W +
    PTS_W +
    visibleColumns.length * STAT_W +
    (columnCount - 1) * GRID_GAP +
    horizontalPadding * 2;
  const NAME_W = Math.max(68, tableWidth - reservedWidth);

  const SortIcon = sortDir === 'desc' ? ChevronDown : ChevronUp;

  function colColor(key: LeaderboardSortKey) {
    return sortKey === key ? '#D86B3D' : 'rgba(245,232,210,0.4)';
  }

  return (
    <View style={{ flex: 1, marginHorizontal: 20 }}>
      <View style={{ width: tableWidth }}>
        {/* Header */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: headerBg,
            borderBottomWidth: 1,
            borderBottomColor: divider,
            paddingVertical: 8,
            paddingHorizontal: horizontalPadding,
            gap: GRID_GAP,
          }}
        >
          <View style={{ width: RANK_W, alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 9, color: 'rgba(245,232,210,0.4)', fontFamily: 'monospace', textTransform: 'uppercase' }}>
              #
            </Text>
          </View>
          <Pressable onPress={() => handleSort('player')} hitSlop={8} style={{ width: NAME_W, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text style={{ fontSize: 9, color: colColor('player'), fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: sortKey === 'player' ? '700' : '400' }}>
              PLAYER
            </Text>
            {sortKey === 'player' && <SortIcon size={8} color="#D86B3D" strokeWidth={2.5} />}
          </Pressable>
          {visibleColumns.map((col) => (
            <Pressable key={col.key} onPress={() => handleSort(col.key)} hitSlop={8} style={{ width: STAT_W, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <Text style={{ fontSize: 9, color: colColor(col.key), fontFamily: 'monospace', textTransform: 'uppercase', fontWeight: sortKey === col.key ? '700' : '400' }}>
                {col.label}
              </Text>
              {sortKey === col.key && <SortIcon size={8} color="#D86B3D" strokeWidth={2.5} />}
            </Pressable>
          ))}
          <Pressable onPress={() => handleSort('total_points')} hitSlop={8} style={{ width: PTS_W, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <Text style={{ fontSize: 9, color: colColor('total_points'), fontFamily: 'monospace', textTransform: 'uppercase', fontWeight: '700', letterSpacing: 0.8 }}>
              PTS
            </Text>
            {sortKey === 'total_points' && <SortIcon size={8} color="#D86B3D" strokeWidth={2.5} />}
          </Pressable>
        </View>

        {/* Rows */}
        {sortedEntries.map((entry, idx) => {
          const isMe = entry.user_id === currentUserId;
          const isLast = idx === sortedEntries.length - 1;
          return (
            <View
              key={entry.user_id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 10,
                paddingHorizontal: horizontalPadding,
                gap: GRID_GAP,
                borderBottomWidth: isLast ? 0 : 1,
                borderBottomColor: divider,
                backgroundColor: isMe ? 'rgba(216,107,61,0.10)' : 'transparent',
                borderRadius: isMe ? 10 : 0,
              }}
            >
              <View style={{ width: RANK_W, alignItems: 'flex-end' }}>
                <Text
                  style={{
                    fontSize: 11,
                    color: entry.position <= 3 ? '#D86B3D' : 'rgba(245,232,210,0.45)',
                    fontWeight: entry.position <= 3 ? '700' : '400',
                    fontFamily: 'monospace',
                  }}
                >
                  {entry.position}
                </Text>
              </View>

              <View style={{ width: NAME_W }}>
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 13,
                    color: isMe ? '#F5E8D2' : 'rgba(245,232,210,0.9)',
                    fontWeight: isMe ? '600' : '400',
                  }}
                >
                  {entry.display_name}
                </Text>
              </View>

              {visibleColumns.map((col) => (
                <View key={col.key} style={{ width: STAT_W, alignItems: 'center' }}>
                  <Text
                    style={{
                      fontSize: 11,
                      color: (entry.points_breakdown[col.key] ?? 0) > 0
                        ? 'rgba(245,232,210,0.85)'
                        : 'rgba(245,232,210,0.22)',
                      fontFamily: 'monospace',
                    }}
                  >
                    {entry.points_breakdown[col.key] ?? 0}
                  </Text>
                </View>
              ))}

              <View style={{ width: PTS_W, alignItems: 'center' }}>
                <Text
                  style={{
                    fontSize: 14,
                    color: isMe ? '#DC7B4F' : '#D86B3D',
                    fontWeight: '700',
                    fontFamily: 'monospace',
                  }}
                >
                  {entry.total_points}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* Legend */}
      {legendItems.length > 0 && (
        <View
          style={{
            marginTop: 16,
            marginBottom: 8,
            padding: 12,
            borderRadius: 12,
            backgroundColor: 'rgba(245,232,210,0.04)',
            borderWidth: 1,
            borderColor: 'rgba(245,232,210,0.07)',
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 6,
          }}
        >
          {legendItems.map(({ label, legend }) => (
            <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text
                style={{
                  fontSize: 10,
                  fontFamily: 'monospace',
                  color: label === 'PTS' ? '#D86B3D' : 'rgba(245,232,210,0.55)',
                  fontWeight: '700',
                  textTransform: 'uppercase',
                }}
              >
                {label}
              </Text>
              <Text style={{ fontSize: 10, color: 'rgba(245,232,210,0.35)' }}>
                {legend}
              </Text>
              <Text style={{ fontSize: 10, color: 'rgba(245,232,210,0.15)', marginLeft: 2 }}>
                ·
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// ─── Tab content ──────────────────────────────────────────────────────────────

function LeaderboardTab({ leagueId, currentUserId }: { leagueId: string; currentUserId: string | undefined }) {
  const { data, isPending, isError, refetch } = useLeagueLeaderboard(leagueId);

  if (isPending) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#D86B3D" />
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <Text tone="muted">Failed to load leaderboard.</Text>
        <Pressable onPress={() => void refetch()} style={{ padding: 8 }}>
          <Text tone="brand">Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (data.leaderboard.length === 0) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text tone="muted">No entries yet.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 32 }}
      showsVerticalScrollIndicator={false}
    >
      <LeaderboardTable
        entries={data.leaderboard}
        currentUserId={currentUserId}
      />
    </ScrollView>
  );
}

function DayHeader({ title }: { title: string }) {
  return (
    <View className="px-5 pt-6 pb-2 flex-row items-center gap-3">
      <View className="flex-1 h-px bg-line" />
      <Text className="font-mono uppercase text-[10px] tracking-[0.2em] text-ink-dim">
        {title}
      </Text>
      <View className="flex-1 h-px bg-line" />
    </View>
  );
}

function LeagueFixtureCard({
  fixture,
  expanded,
  onToggle,
  currentUserId,
}: {
  fixture: LeagueFixtureViewResponse;
  expanded: boolean;
  onToggle: () => void;
  currentUserId: string | undefined;
}) {
  const predictions = useMemo(
    () => [...fixture.predictions].sort((a, b) => (b.points ?? -1) - (a.points ?? -1)),
    [fixture.predictions],
  );
  const fixturePhase = fixture.group !== null && fixture.group !== undefined && fixture.group !== ''
    ? `Group ${fixture.group}`
    : fixture.round;

  return (
    <View className="mx-5 mb-3 rounded-card border border-line bg-surface/40 overflow-hidden">
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`Toggle predictions for ${fixture.home_team_name} vs ${fixture.away_team_name}`}
        className="px-4 pt-3 pb-4"
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center">
            <Text className="font-mono text-ink-muted text-[12px] tracking-[0.08em]">
              {formatTime(fixture.kickoff_at)}
            </Text>
            <Text className="text-ink-dim text-[11px] mx-2">·</Text>
            <Text className="text-ink-dim text-[11px]" numberOfLines={1}>
              {fixturePhase}
            </Text>
            {fixture.status === 'in_progress' && (
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#ef4444', marginLeft: 4 }} />
            )}
          </View>
          {expanded ? <ChevronUp size={16} color="rgba(245,232,210,0.6)" /> : <ChevronDown size={16} color="rgba(245,232,210,0.6)" />}
        </View>

        <View className="mt-3 flex-row items-center">
          <View className="flex-1 items-end pr-3">
            <Text variant="heading" numberOfLines={2} className="text-right text-[12px] leading-snug">
              {fixture.home_team_name}
            </Text>
          </View>

          <View className="w-[72px] flex-row items-center justify-center rounded-pill border border-line bg-surface-raised py-1">
            <Text className="font-display font-bold text-ink text-[18px]" style={{ lineHeight: 22, includeFontPadding: false }}>
              {formatGoals(fixture.goals_home)}
            </Text>
            <Text className="text-ink-dim text-[12px] mx-2">:</Text>
            <Text className="font-display font-bold text-ink text-[18px]" style={{ lineHeight: 22, includeFontPadding: false }}>
              {formatGoals(fixture.goals_away)}
            </Text>
          </View>

          <View className="flex-1 items-start pl-3">
            <Text variant="heading" numberOfLines={2} className="text-left text-[12px] leading-snug">
              {fixture.away_team_name}
            </Text>
          </View>
        </View>
      </Pressable>

      {expanded && (
        <View className="border-t border-line px-4 pb-4 pt-3">
          {predictions.length === 0 ? (
            <Text tone="muted" className="text-[12px]">No predictions submitted.</Text>
          ) : (
            predictions.map((prediction) => {
              const isMe = prediction.user_id === currentUserId;
              return (
              <View
                key={prediction.user_id}
                className="py-2.5 px-2 -mx-2 flex-row items-center border-b border-line/60 last:border-b-0 rounded-[10px]"
                style={isMe ? { backgroundColor: 'rgba(216,107,61,0.10)' } : undefined}
              >
                <View className="flex-1 pr-2">
                  <Text className="text-[13px]" style={isMe ? { color: '#F5E8D2', fontWeight: '600' } : undefined} numberOfLines={1}>
                    {prediction.display_name}
                  </Text>
                </View>

                <View className="w-[68px] items-center">
                  <Text className="font-mono text-[12px]" style={isMe ? { color: '#F5E8D2' } : { color: 'rgba(245,232,210,0.55)' }}>
                    {formatGoals(prediction.goals_home)}:{formatGoals(prediction.goals_away)}
                  </Text>
                </View>

                <View className="w-[64px] items-end">
                  <Text className="font-mono text-[12px] text-brand-500">
                    {prediction.points ?? 0} pts
                  </Text>
                </View>
              </View>
            );
            })
          )}
        </View>
      )}
    </View>
  );
}

function MatchesTab({ leagueId, currentUserId }: { leagueId: string; currentUserId: string | undefined }) {
  const {
    data,
    isPending,
    isError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useLeagueScorePredictions(leagueId);
  const insets = useSafeAreaInsets();

  const [expandedFixtureId, setExpandedFixtureId] = useState<string | null>(null);

  const fixtures = useMemo(() => {
    const items = data?.pages.flatMap((page) => page) ?? [];
    return [...items].sort(
      (a, b) => new Date(a.kickoff_at).getTime() - new Date(b.kickoff_at).getTime(),
    );
  }, [data]);

  const listBottomPadding = insets.bottom + 112;

  const sections = useMemo(() => groupFixturesByDay(fixtures), [fixtures]);

  if (isPending) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#D86B3D" />
      </View>
    );
  }

  if (isError) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <Text tone="muted">Failed to load matches.</Text>
        <Pressable onPress={() => void refetch()} style={{ padding: 8 }}>
          <Text tone="brand">Retry</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <SectionList
      sections={sections}
      keyExtractor={(item) => item.id}
      showsVerticalScrollIndicator={false}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={{ paddingBottom: listBottomPadding }}
      ListHeaderComponent={
        fixtures.length > 0 ? (
          <View className="px-5 pt-1 pb-2">
            <Pressable
              onPress={() => void fetchNextPage()}
              disabled={!hasNextPage || isFetchingNextPage}
              className="h-11 rounded-pill border border-line bg-surface-raised items-center justify-center"
              style={!hasNextPage ? { opacity: 0.45 } : undefined}
              accessibilityRole="button"
              accessibilityLabel="Show more matches"
            >
              {isFetchingNextPage ? (
                <ActivityIndicator color="#D86B3D" />
              ) : (
                <Text className="font-mono uppercase text-[11px] tracking-[0.18em]" tone="brand">
                  {hasNextPage ? 'Show older' : 'No older matches'}
                </Text>
              )}
            </Pressable>
          </View>
        ) : null
      }
      ListEmptyComponent={
        <View className="flex-1 items-center justify-center px-6 py-16">
          <View
            className="w-full rounded-card items-center justify-center py-10 px-5"
            style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(245,232,210,0.16)' }}
          >
            <Text variant="body" tone="dim" align="center" className="leading-relaxed">
              No locked fixtures yet.
            </Text>
          </View>
        </View>
      }
      renderSectionHeader={({ section }) => <DayHeader title={section.title} />}
      renderItem={({ item }) => (
        <LeagueFixtureCard
          fixture={item}
          expanded={expandedFixtureId === item.id}
          currentUserId={currentUserId}
          onToggle={() =>
            setExpandedFixtureId((prev) => (prev === item.id ? null : item.id))
          }
        />
      )}
    />
  );
}

// ─── Outrights ────────────────────────────────────────────────────────────────

function pickColor(pick: PlayoffPick): string {
  if (!pick.name) return 'rgba(245,232,210,0.2)';
  if (pick.pts !== null && pick.pts === 0) return 'rgba(245,232,210,0.25)';
  return '#F5E8D2';
}

function SFCell({ picks, totalPts }: { picks: PlayoffPick[]; totalPts: number | null }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {picks.flatMap((pick, i) => {
          const color = pickColor(pick);
          const nodes = [];
          if (i > 0) {
            nodes.push(
              <Text key={`sep-${i}`} style={{ fontSize: 9, color: 'rgba(245,232,210,0.18)', fontFamily: 'monospace' }}> </Text>,
            );
          }
          nodes.push(
            <Text key={`pick-${i}`} style={{ fontSize: 9, fontFamily: 'monospace', fontWeight: '600', color, textTransform: 'uppercase' }}>
              {pick.name ?? '–'}
            </Text>,
          );
          return nodes;
        })}
      </View>
      {totalPts !== null && (
        <Text style={{ fontSize: 9, color: totalPts > 0 ? '#D86B3D' : 'rgba(245,232,210,0.25)', fontFamily: 'monospace', marginTop: 1 }}>
          {totalPts}
        </Text>
      )}
    </View>
  );
}

function GBCell({ picks, totalPts }: { picks: PlayoffPick[]; totalPts: number | null }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
        {picks.length === 0 ? (
          <Text style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: '600', color: 'rgba(245,232,210,0.2)', textTransform: 'uppercase' }}>–</Text>
        ) : picks.flatMap((pick, i) => {
          const color = pickColor(pick);
          const nodes = [];
          if (i > 0) nodes.push(
            <Text key={`sep-${i}`} style={{ fontSize: 9, color: 'rgba(245,232,210,0.18)', fontFamily: 'monospace' }}>, </Text>,
          );
          nodes.push(
            <Text numberOfLines={1} key={`pick-${i}`} style={{ fontSize: 9, fontFamily: 'monospace', fontWeight: '600', color, textTransform: 'uppercase' }}>
              {pick.name ?? '–'}
            </Text>,
          );
          return nodes;
        })}
      </View>
      {totalPts !== null && (
        <Text style={{ fontSize: 9, color: totalPts > 0 ? '#D86B3D' : 'rgba(245,232,210,0.25)', fontFamily: 'monospace', marginTop: 1 }}>
          {totalPts}
        </Text>
      )}
    </View>
  );
}

function PlayoffPredCell({ pick }: { pick: PlayoffPick }) {
  const color = pickColor(pick);
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: '600', color, textTransform: 'uppercase' }}>
        {pick.name ?? '–'}
      </Text>
      {pick.pts !== null && (
        <Text style={{ fontSize: 9, color: pick.pts > 0 ? '#D86B3D' : 'rgba(245,232,210,0.25)', fontFamily: 'monospace', marginTop: 1 }}>
          {pick.pts}
        </Text>
      )}
    </View>
  );
}

function PlayoffPredictionsTable({
  rows,
  currentUserId,
}: {
  rows: PlayoffPredictionRow[];
  currentUserId: string | undefined;
}) {
  const [sortKey, setSortKey] = useState<PlayoffSortKey>('pts');
  const [sortDir, setSortDir] = useState<PlayoffSortDir>('desc');

  function handleSort(key: PlayoffSortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'player': cmp = a.display_name.localeCompare(b.display_name); break;
        case 'sf':     cmp = (a.sf.totalPts ?? 0) - (b.sf.totalPts ?? 0); break;
        case 'gb':     cmp = (a.gb.totalPts ?? 0) - (b.gb.totalPts ?? 0); break;
        case 'ch':     cmp = (a.ch.pts ?? 0) - (b.ch.pts ?? 0); break;
        case 'pts':    cmp = a.total - b.total; break;
      }
      return sortDir === 'desc' ? -cmp : cmp;
    });
  }, [rows, sortKey, sortDir]);

  const divider = 'rgba(245,232,210,0.07)';
  const SF_W = 88;
  const GB_W = 65;
  const CH_W = 36;
  const PTS_W = 44;
  const GAP = 4;
  const PAD = 10;

  const SortIcon = sortDir === 'desc' ? ChevronDown : ChevronUp;

  function colColor(key: PlayoffSortKey) {
    return sortKey === key ? '#D86B3D' : 'rgba(245,232,210,0.3)';
  }

  return (
    <View style={{ marginHorizontal: 20, marginTop: 12, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: divider }}>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(245,232,210,0.05)', paddingHorizontal: PAD, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: divider, gap: GAP }}>
        <Pressable onPress={() => handleSort('player')} hitSlop={8} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Text style={{ fontSize: 9, fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: 0.8, color: colColor('player'), fontWeight: sortKey === 'player' ? '700' : '400' }}>Player</Text>
          {sortKey === 'player' && <SortIcon size={8} color="#D86B3D" strokeWidth={2.5} />}
        </Pressable>
        {(['sf', 'gb', 'ch', 'pts'] as const).map((key) => {
          const w = key === 'sf' ? SF_W : key === 'gb' ? GB_W : key === 'ch' ? CH_W : PTS_W;
          const label = key.toUpperCase();
          return (
            <Pressable key={key} onPress={() => handleSort(key)} hitSlop={8} style={{ width: w, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <Text style={{ fontSize: 9, fontFamily: 'monospace', textTransform: 'uppercase', color: colColor(key), fontWeight: sortKey === key ? '700' : '400' }}>{label}</Text>
              {sortKey === key && <SortIcon size={8} color="#D86B3D" strokeWidth={2.5} />}
            </Pressable>
          );
        })}
      </View>

      {/* Rows */}
      {sortedRows.map((row, idx) => {
        const isMe = row.user_id === currentUserId;
        const isLast = idx === sortedRows.length - 1;
        return (
          <View
            key={row.user_id}
            style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: PAD, paddingVertical: 9, gap: GAP, borderBottomWidth: isLast ? 0 : 1, borderBottomColor: divider, backgroundColor: isMe ? 'rgba(216,107,61,0.10)' : 'transparent' }}
          >
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 12, color: isMe ? '#F5E8D2' : 'rgba(245,232,210,0.85)', fontWeight: isMe ? '600' : '400' }}>
                {row.display_name}
              </Text>
            </View>
            <View style={{ width: SF_W, alignItems: 'center' }}>
              <SFCell picks={row.sf.picks} totalPts={row.sf.totalPts} />
            </View>
            <View style={{ width: GB_W, alignItems: 'center' }}>
              <GBCell picks={row.gb.picks} totalPts={row.gb.totalPts} />
            </View>
            <View style={{ width: CH_W, alignItems: 'center' }}>
              <PlayoffPredCell pick={row.ch} />
            </View>
            <View style={{ width: PTS_W, alignItems: 'center' }}>
              <Text style={{ fontSize: 13, fontFamily: 'monospace', fontWeight: '700', color: isMe ? '#DC7B4F' : '#D86B3D' }}>
                {row.total}
              </Text>
            </View>
          </View>
        );
      })}

      {/* Legend */}
      <View style={{ paddingHorizontal: PAD, paddingVertical: 9, borderTopWidth: 1, borderTopColor: divider, flexDirection: 'row', flexWrap: 'wrap', gap: 8, backgroundColor: 'rgba(245,232,210,0.02)' }}>
        {([
          { label: 'SF', legend: 'semifinalists' },
          { label: 'GB', legend: 'golden boot' },
          { label: 'CH', legend: 'champion' },
          { label: 'PTS', legend: 'total' },
        ] as const).map(({ label, legend }) => (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={{ fontSize: 10, fontFamily: 'monospace', fontWeight: '700', color: label === 'PTS' ? '#D86B3D' : 'rgba(245,232,210,0.45)', textTransform: 'uppercase' }}>
              {label}
            </Text>
            <Text style={{ fontSize: 10, color: 'rgba(245,232,210,0.28)' }}>{legend}</Text>
            <Text style={{ fontSize: 10, color: 'rgba(245,232,210,0.13)', marginLeft: 2 }}>·</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function PlayoffsView({
  leagueId,
  tournamentId,
  currentUserId,
}: {
  leagueId: string;
  tournamentId: string;
  currentUserId: string | undefined;
}) {
  const resolvedTournamentId = tournamentId !== '' ? tournamentId : undefined;
  const { data: outcomes } = useTournamentOutcomes(resolvedTournamentId);
  const { data: playoffPredictions, isPending, isError, refetch } = useLeaguePlayoffPredictions(leagueId);
  const insets = useSafeAreaInsets();

  const semifinalists = useMemo(
    () => outcomes?.team_outcomes.filter((o) => o.category === 'semifinalist') ?? [],
    [outcomes],
  );
  const goldenBoots = useMemo(
    () => outcomes?.player_outcomes.filter((o) => o.category === 'total_top_scorer') ?? [],
    [outcomes],
  );
  const champion = useMemo(
    () => outcomes?.team_outcomes.find((o) => o.category === 'winner') ?? null,
    [outcomes],
  );
  const rows = useMemo(
    () => (playoffPredictions ? buildPlayoffRows(playoffPredictions) : []),
    [playoffPredictions],
  );

  const divider = 'rgba(245,232,210,0.07)';
  const cardStyle = {
    marginHorizontal: 20,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: divider,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(245,232,210,0.03)',
  } as const;
  const eyebrowStyle = {
    fontSize: 9,
    fontFamily: 'monospace',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    color: 'rgba(245,232,210,0.3)',
    marginBottom: 3,
  } as const;

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 120 }}
      showsVerticalScrollIndicator={false}
    >
      {/* Semifinalists */}
      <View style={{ ...cardStyle, paddingVertical: 12 }}>
        <Text style={eyebrowStyle}>Semifinalists</Text>
        {semifinalists.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
            {semifinalists.map((sf) => (
              <View
                key={sf.id}
                style={{
                  paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: 'rgba(245,232,210,0.12)',
                backgroundColor: 'rgba(245,232,210,0.05)',
              }}
            >
              <Text style={{ fontSize: 12, fontFamily: 'monospace', color: '#F5E8D2', fontWeight: '600' }}>
                {sf.team_name}
              </Text>
            </View>
          ))}
        </View>) : (
          <Text style={{ fontSize: 12, fontFamily: 'monospace', color: '#F5E8D2', fontWeight: '600' }}>
            -
          </Text>
        )}
      </View>

      {/* Golden Boot */}
      <View style={{ ...cardStyle, paddingVertical: 12 }}>
        <Text style={eyebrowStyle}>Golden Boot</Text>
        {goldenBoots.length === 0 && (
          <Text style={{ fontSize: 13, color: 'rgba(245,232,210,0.45)' }}>-</Text>
        )}
        {goldenBoots.map((g) => (
          <View key={g.id} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginBottom: 2 }}>
            <Text style={{ fontSize: 14, color: '#F5E8D2', fontWeight: '600' }} numberOfLines={1}>
              {g.player_name}
            </Text>
            <Text style={{ fontSize: 11, color: 'rgba(245,232,210,0.45)' }} numberOfLines={1}>
              {g.team_name}
            </Text>
          </View>
        ))}
      </View>

      {/* Champion */}
       <View style={cardStyle}>
        <Text style={eyebrowStyle}>Champion</Text>
        <Text style={{ fontSize: 14, color: '#F5E8D2', fontWeight: '600' }} numberOfLines={1}>
          {champion?.team_name || '-'}
        </Text>
      </View>

      {/* Predictions divider */}
      <View
        style={{
          marginHorizontal: 20,
          marginTop: semifinalists.length === 0 && goldenBoots.length === 0 && champion === null ? 0 : 8,
          marginBottom: 4,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(245,232,210,0.07)' }} />
        <Text style={{ fontSize: 9, fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: 2.5, color: 'rgba(245,232,210,0.3)' }}>
          Predictions
        </Text>
        <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(245,232,210,0.07)' }} />
      </View>

      {isPending && (
        <View style={{ alignItems: 'center', paddingVertical: 28 }}>
          <ActivityIndicator color="#D86B3D" />
        </View>
      )}

      {isError && (
        <View style={{ alignItems: 'center', paddingVertical: 28, gap: 8 }}>
          <Text style={{ fontSize: 13, color: 'rgba(245,232,210,0.45)' }}>
            Predictions not available yet.
          </Text>
          <Pressable onPress={() => void refetch()} style={{ padding: 8 }}>
            <Text style={{ fontSize: 13, color: '#D86B3D' }}>Retry</Text>
          </Pressable>
        </View>
      )}

      {!isPending && !isError && rows.length === 0 && (
        <View style={{ alignItems: 'center', paddingVertical: 28 }}>
          <Text style={{ fontSize: 13, color: 'rgba(245,232,210,0.45)' }}>
            No predictions yet.
          </Text>
        </View>
      )}

      {!isPending && !isError && rows.length > 0 && (
        <PlayoffPredictionsTable rows={rows} currentUserId={currentUserId} />
      )}
    </ScrollView>
  );
}

function OutrightsSubControl({
  value,
  onChange,
}: {
  value: OutrightsSubTab;
  onChange: (t: OutrightsSubTab) => void;
}) {
  const tabs: { id: OutrightsSubTab; label: string }[] = [
    { id: 'groups', label: 'Groups' },
    { id: 'playoffs', label: 'Playoffs' },
  ];

  return (
    <View
      style={{
        flexDirection: 'row',
        alignSelf: 'flex-start',
        marginHorizontal: 20,
        marginTop: 8,
        marginBottom: 4,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(245,232,210,0.10)',
        backgroundColor: 'rgba(245,232,210,0.04)',
        padding: 3,
      }}
    >
      {tabs.map(({ id, label }) => {
        const active = id === value;
        return (
          <Pressable
            key={id}
            onPress={() => onChange(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: active ? 'rgba(216,107,61,0.18)' : 'transparent',
            }}
          >
            <Text
              style={{
                fontFamily: 'monospace',
                textTransform: 'uppercase',
                fontSize: 10,
                letterSpacing: 2,
                color: active ? '#D86B3D' : 'rgba(245,232,210,0.45)',
                fontWeight: active ? '700' : '400',
              }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function GroupNavigator({
  groups,
  activeIndex,
  onPrev,
  onNext,
}: {
  groups: string[];
  activeIndex: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const atStart = activeIndex === 0;
  const atEnd = activeIndex === groups.length - 1;
  const label = groups[activeIndex] ?? '';

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        gap: 20,
      }}
    >
      <Pressable
        onPress={onPrev}
        disabled={atStart}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Previous group"
        style={{ opacity: atStart ? 0.2 : 1 }}
      >
        <ChevronLeft size={18} color="rgba(245,232,210,0.8)" strokeWidth={1.8} />
      </Pressable>

      <View style={{ alignItems: 'center', minWidth: 80 }}>
        <Text
          style={{
            fontFamily: 'monospace',
            fontSize: 9,
            letterSpacing: 3,
            color: 'rgba(245,232,210,0.35)',
            textTransform: 'uppercase',
            marginBottom: 2,
          }}
        >
          Group
        </Text>
        <Text
          style={{
            fontFamily: 'monospace',
            fontSize: 24,
            fontWeight: '700',
            color: '#F5E8D2',
            letterSpacing: 2,
          }}
        >
          {label}
        </Text>
      </View>

      <Pressable
        onPress={onNext}
        disabled={atEnd}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Next group"
        style={{ opacity: atEnd ? 0.2 : 1 }}
      >
        <ChevronRight size={18} color="rgba(245,232,210,0.8)" strokeWidth={1.8} />
      </Pressable>
    </View>
  );
}

function GroupStandingsTable({ entries, advancedTeamIds }: { entries: TournamentGroupTableEntry[]; advancedTeamIds: Set<string> }) {
  const sorted = useMemo(() => [...entries].sort((a, b) => a.position - b.position), [entries]);
  const divider = 'rgba(245,232,210,0.07)';
  const hdr = { fontSize: 9, color: 'rgba(245,232,210,0.3)', fontFamily: 'monospace', textTransform: 'uppercase' } as const;
  const fmtStat = (n: number | undefined) => n !== undefined ? `${n}` : '-';

  return (
    <View
      style={{
        marginHorizontal: 20,
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: divider,
      }}
    >
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: 'rgba(245,232,210,0.05)',
          paddingHorizontal: 10,
          paddingVertical: 7,
          borderBottomWidth: 1,
          borderBottomColor: divider,
        }}
      >
        <View style={{ width: 16 }}><Text style={hdr}>#</Text></View>
        <View style={{ flex: 1 }}><Text style={{ ...hdr, letterSpacing: 0.8 }}>Team</Text></View>
        <View style={{ width: 20, alignItems: 'center' }}><Text style={hdr}>W</Text></View>
        <View style={{ width: 20, alignItems: 'center' }}><Text style={hdr}>D</Text></View>
        <View style={{ width: 20, alignItems: 'center' }}><Text style={hdr}>L</Text></View>
        <View style={{ width: 24, alignItems: 'center' }}><Text style={hdr}>GF</Text></View>
        <View style={{ width: 24, alignItems: 'center' }}><Text style={hdr}>GA</Text></View>
        <View style={{ width: 26, alignItems: 'center' }}><Text style={hdr}>GD</Text></View>
        <View style={{ width: 26, alignItems: 'center' }}><Text style={{ ...hdr, color: '#D86B3D', fontWeight: '700' }}>Pts</Text></View>
      </View>

      {/* Rows */}
      {sorted.map((entry, idx) => {
        const advances = advancedTeamIds.has(entry.team_id);
        const isLast = idx === sorted.length - 1;
        const gd = (entry.goals_for !== undefined && entry.goals_against !== undefined)
          ? entry.goals_for - entry.goals_against
          : undefined;
        const gdStr = gd !== undefined ? (gd > 0 ? `+${gd}` : `${gd}`) : '-';
        const gdColor = gd === undefined
          ? 'rgba(245,232,210,0.4)'
          : gd > 0 ? 'rgba(134,239,172,0.75)' : gd < 0 ? 'rgba(252,165,165,0.75)' : 'rgba(245,232,210,0.4)';
        return (
          <View
            key={entry.team_id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 10,
              paddingVertical: 10,
              borderBottomWidth: isLast ? 0 : 1,
              borderBottomColor: divider,
              backgroundColor: advances ? 'rgba(216,107,61,0.05)' : 'transparent',
            }}
          >
            <View style={{ width: 16 }}>
              <Text style={{ fontSize: 11, fontFamily: 'monospace', color: advances ? '#D86B3D' : 'rgba(245,232,210,0.3)', fontWeight: advances ? '700' : '400' }}>
                {entry.position}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 13, color: advances ? '#F5E8D2' : 'rgba(245,232,210,0.7)', fontWeight: advances ? '500' : '400' }}>
                {entry.team_name}
              </Text>
            </View>
            <View style={{ width: 20, alignItems: 'center' }}>
              <Text style={{ fontSize: 11, fontFamily: 'monospace', color: 'rgba(245,232,210,0.4)' }}>{fmtStat(entry.won)}</Text>
            </View>
            <View style={{ width: 20, alignItems: 'center' }}>
              <Text style={{ fontSize: 11, fontFamily: 'monospace', color: 'rgba(245,232,210,0.4)' }}>{fmtStat(entry.drawn)}</Text>
            </View>
            <View style={{ width: 20, alignItems: 'center' }}>
              <Text style={{ fontSize: 11, fontFamily: 'monospace', color: 'rgba(245,232,210,0.4)' }}>{fmtStat(entry.lost)}</Text>
            </View>
            <View style={{ width: 24, alignItems: 'center' }}>
              <Text style={{ fontSize: 11, fontFamily: 'monospace', color: 'rgba(245,232,210,0.4)' }}>{fmtStat(entry.goals_for)}</Text>
            </View>
            <View style={{ width: 24, alignItems: 'center' }}>
              <Text style={{ fontSize: 11, fontFamily: 'monospace', color: 'rgba(245,232,210,0.4)' }}>{fmtStat(entry.goals_against)}</Text>
            </View>
            <View style={{ width: 26, alignItems: 'center' }}>
              <Text style={{ fontSize: 11, fontFamily: 'monospace', color: gdColor }}>{gdStr}</Text>
            </View>
            <View style={{ width: 26, alignItems: 'center' }}>
              <Text style={{ fontSize: 13, fontFamily: 'monospace', color: '#D86B3D', fontWeight: '700' }}>{entry.points}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function buildGroupPredictionRows(data: LeagueGroupPredictions): GroupPredictionRow[] {
  const userMap = new Map<string, GroupPredictionRow>();

  function getUser(userId: string, displayName: string): GroupPredictionRow {
    const existing = userMap.get(userId);
    if (existing) return existing;
    const row: GroupPredictionRow = {
      user_id: userId,
      display_name: displayName,
      ko1: { name: null, pts: null },
      ko2: { name: null, pts: null },
      w: { name: null, pts: null },
      top_scorer: { name: null, pts: null },
    };
    userMap.set(userId, row);
    return row;
  }

  for (const cat of data.team_predictions) {
    for (const pick of cat.predictions) {
      const row = getUser(pick.user_id, pick.display_name);
      const abbr = pick.team_name ? pick.team_name.slice(0, 3).toUpperCase() : null;
      if (cat.category === 'group_winner') {
        row.w = { name: abbr, pts: pick.points ?? null };
      } else if (cat.category === 'playoff') {
        const slot = cat.slot_index ?? 0;
        if (slot === 0) {
          row.ko1 = { name: abbr, pts: pick.points ?? null };
        } else {
          row.ko2 = { name: abbr, pts: pick.points ?? null };
        }
      }
    }
  }

  for (const cat of data.player_predictions) {
    if (cat.category !== 'group_top_scorer') continue;
    for (const pick of cat.predictions) {
      const row = getUser(pick.user_id, pick.display_name);
      const lastName = pick.player_name
        ? (pick.player_name.split(' ').pop() ?? pick.player_name)
        : null;
      row.top_scorer = { name: lastName, pts: pick.points ?? null };
    }
  }

  return Array.from(userMap.values());
}

function buildPlayoffRows(data: LeaguePlayoffPredictions): PlayoffPredictionRow[] {
  const userMap = new Map<string, PlayoffPredictionRow>();
  const emptyPick: PlayoffPick = { name: null, pts: null };

  function getUser(userId: string, displayName: string): PlayoffPredictionRow {
    const existing = userMap.get(userId);
    if (existing) return existing;
    const row: PlayoffPredictionRow = {
      user_id: userId,
      display_name: displayName,
      sf: { picks: [{ ...emptyPick }, { ...emptyPick }, { ...emptyPick }, { ...emptyPick }], totalPts: null },
      gb: { picks: [], totalPts: null },
      ch: { ...emptyPick },
      total: 0,
    };
    userMap.set(userId, row);
    return row;
  }

  for (const cat of data.team_predictions) {
    for (const pick of cat.predictions) {
      const row = getUser(pick.user_id, pick.display_name);
      const abbr = pick.team_name ? pick.team_name.slice(0, 3).toUpperCase() : null;
      if (cat.category === 'semifinalist') {
        const slot = cat.slot_index ?? 0;
        if (slot >= 0 && slot <= 3) row.sf.picks[slot] = { name: abbr, pts: pick.points ?? null };
        if (pick.points != null) row.sf.totalPts = (row.sf.totalPts ?? 0) + pick.points;
      } else if (cat.category === 'winner') {
        row.ch = { name: abbr, pts: pick.points ?? null };
      }
    }
  }

  for (const cat of data.player_predictions) {
    if (cat.category !== 'total_top_scorer') continue;
    for (const pick of cat.predictions) {
      const row = getUser(pick.user_id, pick.display_name);
      const lastName = pick.player_name
        ? (pick.player_name.split(' ').pop() ?? pick.player_name)
        : null;
      row.gb.picks.push({ name: lastName, pts: pick.points ?? null });
      if (pick.points != null) row.gb.totalPts = (row.gb.totalPts ?? 0) + pick.points;
    }
  }

  for (const row of userMap.values()) {
    row.total = (row.sf.totalPts ?? 0) + (row.gb.totalPts ?? 0) + (row.ch.pts ?? 0);
  }

  return Array.from(userMap.values());
}

function PredCell({ name, pts }: { name: string | null; pts: number | null }) {
  const nameColor = !name ? 'rgba(245,232,210,0.2)' : pts !== null && pts === 0 ? 'rgba(245,232,210,0.25)' : '#F5E8D2';
  return (
    <View style={{ alignItems: 'center' }}>
      <Text
        style={{
          fontSize: 11,
          fontFamily: 'monospace',
          fontWeight: '600',
          color: nameColor,
          textTransform: 'uppercase',
        }}
      >
        {name ?? '–'}
      </Text>
      {pts !== null && (
        <Text style={{ fontSize: 9, color: pts > 0 ? '#D86B3D' : 'rgba(245,232,210,0.25)', fontFamily: 'monospace', marginTop: 1 }}>
          {pts}
        </Text>
      )}
    </View>
  );
}

function GroupPredictionsTable({
  rows,
  currentUserId,
}: {
  rows: GroupPredictionRow[];
  currentUserId: string | undefined;
}) {
  const divider = 'rgba(245,232,210,0.07)';
  const PLAYER_W = 100;
  const KO_W = 46;
  const TS_W = 70;
  const GAP = 4;
  const PAD = 10;

  return (
    <View
      style={{
        marginHorizontal: 20,
        marginTop: 12,
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: divider,
      }}
    >
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: 'rgba(245,232,210,0.05)',
          paddingHorizontal: PAD,
          paddingVertical: 7,
          borderBottomWidth: 1,
          borderBottomColor: divider,
          gap: GAP,
        }}
      >
        <View style={{ width: PLAYER_W }}>
          <Text style={{ fontSize: 9, color: 'rgba(245,232,210,0.3)', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: 0.8 }}>
            Player
          </Text>
        </View>
        {(['W', 'KO1', 'KO2'] as const).map((label) => (
          <View key={label} style={{ width: KO_W, alignItems: 'center' }}>
            <Text style={{ fontSize: 9, color: 'rgba(245,232,210,0.3)', fontFamily: 'monospace', textTransform: 'uppercase' }}>
              {label}
            </Text>
          </View>
        ))}
        <View style={{ width: TS_W, alignItems: 'center' }}>
          <Text style={{ fontSize: 9, color: 'rgba(245,232,210,0.3)', fontFamily: 'monospace', textTransform: 'uppercase' }}>
            TS
          </Text>
        </View>
      </View>

      {/* Rows */}
      {rows.map((row, idx) => {
        const isMe = row.user_id === currentUserId;
        const isLast = idx === rows.length - 1;
        return (
          <View
            key={row.user_id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: PAD,
              paddingVertical: 9,
              gap: GAP,
              borderBottomWidth: isLast ? 0 : 1,
              borderBottomColor: divider,
              backgroundColor: isMe ? 'rgba(216,107,61,0.10)' : 'transparent',
            }}
          >
            <View style={{ width: PLAYER_W }}>
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 12,
                  color: isMe ? '#F5E8D2' : 'rgba(245,232,210,0.85)',
                  fontWeight: isMe ? '600' : '400',
                }}
              >
                {row.display_name}
              </Text>
            </View>
            <View style={{ width: KO_W, alignItems: 'center' }}>
              <PredCell name={row.w.name} pts={row.w.pts} />
            </View>
            <View style={{ width: KO_W, alignItems: 'center' }}>
              <PredCell name={row.ko1.name} pts={row.ko1.pts} />
            </View>
            <View style={{ width: KO_W, alignItems: 'center' }}>
              <PredCell name={row.ko2.name} pts={row.ko2.pts} />
            </View>
            <View style={{ width: TS_W, alignItems: 'center' }}>
              <PredCell name={row.top_scorer.name} pts={row.top_scorer.pts} />
            </View>
          </View>
        );
      })}

      {/* Legend */}
      <View
        style={{
          paddingHorizontal: PAD,
          paddingVertical: 9,
          borderTopWidth: 1,
          borderTopColor: divider,
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          backgroundColor: 'rgba(245,232,210,0.02)',
        }}
      >
        {(
          [
            { label: 'W', legend: 'group winner' },
            { label: 'KO1', legend: '1st qualifier' },
            { label: 'KO2', legend: '2nd qualifier' },
            { label: 'TS', legend: 'top scorer' },
          ] as const
        ).map(({ label, legend }) => (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text
              style={{
                fontSize: 10,
                fontFamily: 'monospace',
                fontWeight: '700',
                color: 'rgba(245,232,210,0.45)',
                textTransform: 'uppercase',
              }}
            >
              {label}
            </Text>
            <Text style={{ fontSize: 10, color: 'rgba(245,232,210,0.28)' }}>{legend}</Text>
            <Text style={{ fontSize: 10, color: 'rgba(245,232,210,0.13)', marginLeft: 2 }}>·</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function GroupTopScorerCard({ outcomes }: { outcomes: PlayerOutcome[] }) {
  const divider = 'rgba(245,232,210,0.07)';
  return (
    <View
      style={{
        marginHorizontal: 20,
        marginTop: 8,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: divider,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: 'rgba(245,232,210,0.03)',
      }}
    >
      <Text
        style={{
          fontSize: 9,
          fontFamily: 'monospace',
          textTransform: 'uppercase',
          letterSpacing: 1.5,
          color: 'rgba(245,232,210,0.3)',
          marginBottom: 6,
        }}
      >
        Group Top Scorer(s)
      </Text>
      {outcomes.length === 0 && (
        <Text style={{ fontSize: 13, color: 'rgba(245,232,210,0.45)' }}>
          -
        </Text>
      )}
      {outcomes.map((outcome) => (
        <View key={outcome.id} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginBottom: 2 }}>
          <Text style={{ fontSize: 14, color: '#F5E8D2', fontWeight: '600' }} numberOfLines={1}>
            {outcome.player_name}
          </Text>
          <Text style={{ fontSize: 11, color: 'rgba(245,232,210,0.45)' }} numberOfLines={1}>
            {outcome.team_name}
          </Text>
        </View>
      ))}
    </View>
  );
}

function GroupPageContent({
  group,
  leagueId,
  groupEntries,
  topScorers,
  currentUserId,
  width,
  advancedTeamIds,
}: {
  group: string;
  leagueId: string;
  groupEntries: TournamentGroupTableEntry[];
  topScorers: PlayerOutcome[];
  currentUserId: string | undefined;
  width: number;
  advancedTeamIds: Set<string>;
}) {
  const insets = useSafeAreaInsets();
  const { data, isPending, isError, refetch } = useLeagueGroupPredictions(leagueId, group);
  const rows = useMemo(() => (data ? buildGroupPredictionRows(data) : []), [data]);

  return (
    <ScrollView
      style={{ width }}
      contentContainerStyle={{ paddingTop: 4, paddingBottom: insets.bottom + 120 }}
      showsVerticalScrollIndicator={false}
    >
      {groupEntries.length > 0 && <GroupStandingsTable entries={groupEntries} advancedTeamIds={advancedTeamIds} />}
      <GroupTopScorerCard outcomes={topScorers} />

      {/* Predictions section header */}
      <View
        style={{
          marginHorizontal: 20,
          marginTop: 16,
          marginBottom: 4,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(245,232,210,0.07)' }} />
        <Text
          style={{
            fontSize: 9,
            fontFamily: 'monospace',
            textTransform: 'uppercase',
            letterSpacing: 2.5,
            color: 'rgba(245,232,210,0.3)',
          }}
        >
          Predictions
        </Text>
        <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(245,232,210,0.07)' }} />
      </View>

      {isPending && (
        <View style={{ alignItems: 'center', paddingVertical: 28 }}>
          <ActivityIndicator color="#D86B3D" />
        </View>
      )}

      {isError && (
        <View style={{ alignItems: 'center', paddingVertical: 28, gap: 8 }}>
          <Text style={{ fontSize: 13, color: 'rgba(245,232,210,0.45)' }}>
            Predictions not available yet.
          </Text>
          <Pressable onPress={() => void refetch()} style={{ padding: 8 }}>
            <Text style={{ fontSize: 13, color: '#D86B3D' }}>Retry</Text>
          </Pressable>
        </View>
      )}

      {!isPending && !isError && rows.length === 0 && (
        <View style={{ alignItems: 'center', paddingVertical: 28 }}>
          <Text style={{ fontSize: 13, color: 'rgba(245,232,210,0.45)' }}>
            No predictions submitted.
          </Text>
        </View>
      )}

      {!isPending && !isError && rows.length > 0 && (
        <GroupPredictionsTable rows={rows} currentUserId={currentUserId} />
      )}
    </ScrollView>
  );
}

function GroupsView({
  leagueId,
  tournamentId,
  currentUserId,
  activeIndex,
  onActiveIndexChange,
}: {
  leagueId: string;
  tournamentId: string;
  currentUserId: string | undefined;
  activeIndex: number;
  onActiveIndexChange: (i: number) => void;
}) {
  const resolvedTournamentId = tournamentId !== '' ? tournamentId : undefined;
  const { data: groupTable, isPending: tableLoading, isError: tableError } = useGroupTable(resolvedTournamentId);
  const { data: outcomes } = useTournamentOutcomes(resolvedTournamentId);
  const { width: screenWidth } = useWindowDimensions();

  const groups = useMemo(() => {
    if (!groupTable) return [];
    return [...new Set(groupTable.map((e) => e.group_letter))].sort();
  }, [groupTable]);

  const groupTopScorerMap = useMemo(() => {
    const map = new Map<string, PlayerOutcome[]>();
    if (!outcomes || !groupTable) return map;
    for (const outcome of outcomes.player_outcomes) {
      if (outcome.category !== 'group_top_scorer') continue;
      const entry = groupTable.find((e) => e.team_id === outcome.team_id);
      if (entry) {
        const existing = map.get(entry.group_letter);
        if (existing) existing.push(outcome);
        else map.set(entry.group_letter, [outcome]);
      }
    }
    return map;
  }, [outcomes, groupTable]);

  const advancedTeamIds = useMemo(() => {
    const ids = new Set<string>();
    if (outcomes) {
      for (const outcome of outcomes.team_outcomes) {
        if (outcome.category === 'playoff' || outcome.category === 'group_winner') ids.add(outcome.team_id);
      }
    }
    if (groupTable) {
      const thirdPlaced = groupTable
        .filter((e) => e.position === 3)
        .sort((a, b) => {
          const ptsDiff = b.points - a.points;
          if (ptsDiff !== 0) return ptsDiff;
          const gdA = (a.goals_for ?? 0) - (a.goals_against ?? 0);
          const gdB = (b.goals_for ?? 0) - (b.goals_against ?? 0);
          const gdDiff = gdB - gdA;
          if (gdDiff !== 0) return gdDiff;
          return (b.goals_for ?? 0) - (a.goals_for ?? 0);
        });
      thirdPlaced.slice(0, 8).forEach((e) => ids.add(e.team_id));
    }
    return ids;
  }, [outcomes, groupTable]);

  const flatListRef = useRef<FlatList<string>>(null);

  function handleArrow(dir: -1 | 1) {
    const next = Math.max(0, Math.min(groups.length - 1, activeIndex + dir));
    onActiveIndexChange(next);
    flatListRef.current?.scrollToIndex({ index: next, animated: true });
  }

  if (tableLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#D86B3D" />
      </View>
    );
  }

  if (tableError || groups.length === 0) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 13, color: 'rgba(245,232,210,0.45)' }}>
          Group data unavailable.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <GroupNavigator
        groups={groups}
        activeIndex={activeIndex}
        onPrev={() => handleArrow(-1)}
        onNext={() => handleArrow(1)}
      />

      <FlatList
        ref={flatListRef}
        horizontal
        pagingEnabled
        data={groups}
        keyExtractor={(g) => g}
        showsHorizontalScrollIndicator={false}
        initialNumToRender={1}
        windowSize={3}
        initialScrollIndex={activeIndex}
        getItemLayout={(_, index) => ({
          length: screenWidth,
          offset: screenWidth * index,
          index,
        })}
        onMomentumScrollEnd={(e) => {
          const index = Math.round(e.nativeEvent.contentOffset.x / screenWidth);
          onActiveIndexChange(index);
        }}
        renderItem={({ item: group }) => (
          <GroupPageContent
            group={group}
            leagueId={leagueId}
            groupEntries={groupTable?.filter((e) => e.group_letter === group) ?? []}
            topScorers={groupTopScorerMap.get(group) ?? []}
            currentUserId={currentUserId}
            width={screenWidth}
            advancedTeamIds={advancedTeamIds}
          />
        )}
        style={{ flex: 1 }}
      />
    </View>
  );
}

function OutrightsTab({
  leagueId,
  tournamentId,
  currentUserId,
}: {
  leagueId: string;
  tournamentId: string;
  currentUserId: string | undefined;
}) {
  const [subTab, setSubTab] = useState<OutrightsSubTab>('groups');
  const [groupIndex, setGroupIndex] = useState(0);

  return (
    <View style={{ flex: 1 }}>
      <OutrightsSubControl value={subTab} onChange={setSubTab} />
      {subTab === 'groups' && (
        <GroupsView
          leagueId={leagueId}
          tournamentId={tournamentId}
          currentUserId={currentUserId}
          activeIndex={groupIndex}
          onActiveIndexChange={setGroupIndex}
        />
      )}
      {subTab === 'playoffs' && (
        <PlayoffsView
          leagueId={leagueId}
          tournamentId={tournamentId}
          currentUserId={currentUserId}
        />
      )}
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function LeagueScreen() {
  const { data: leagues, isPending: leaguesPending } = useLeagues();
  const { data: currentUser } = useCurrentUser();
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<LeagueTab>('leaderboard');

  const [pendingDelete, setPendingDelete] = useState<LeagueItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingLeave, setPendingLeave] = useState<LeagueItem | null>(null);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  const { mutate: deleteLeague, isPending: deleting } = useDeleteLeague();
  const { mutate: leaveLeague, isPending: leaving } = useLeaveLeague();

  const leagueList = useMemo<LeagueItem[]>(
    () =>
      (leagues ?? []).map((l) => ({
        id: l.id,
        name: l.name,
        code: l.code,
        isAdmin: l.owner_id === currentUser?.id,
        members: l.member_count,
        tournamentId: l.tournament_id,
      })),
    [leagues, currentUser],
  );

  // Auto-select first league when data loads
  const resolvedLeagueId = selectedLeagueId || (leagueList[0]?.id ?? '');
  const tournamentId = leagueList.find((l) => l.id === resolvedLeagueId)?.tournamentId ?? '';

  const { data: matchesData } = useLeagueScorePredictions(resolvedLeagueId);
  const hasLiveMatches = useMemo(
    () => matchesData?.pages.some((page) => page.some((f) => f.status === 'in_progress')) ?? false,
    [matchesData],
  );

  function handleConfirmDelete() {
    if (!pendingDelete) return;
    deleteLeague(pendingDelete.id, {
      onSuccess: () => setPendingDelete(null),
      onError: (err) => {
        setDeleteError(
          err instanceof ApiError && err.status === 403
            ? 'Only the league owner can delete it.'
            : 'Failed to delete league. Please try again.',
        );
      },
    });
  }

  function handleConfirmLeave() {
    if (!pendingLeave || !currentUser) return;
    leaveLeague(
      { leagueId: pendingLeave.id, userId: currentUser.id },
      {
        onSuccess: () => setPendingLeave(null),
        onError: (err) => {
          setLeaveError(
            err instanceof ApiError && err.status === 403
              ? "You can't leave a league you own. Delete it instead."
              : 'Failed to leave league. Please try again.',
          );
        },
      },
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <WarmTopGlow height={380} />

      {/* Header */}
      <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 }}>
        <Text variant="eyebrow" style={{ marginBottom: 8 }}>League</Text>
        {leaguesPending ? (
          <ActivityIndicator color="#D86B3D" style={{ alignSelf: 'flex-start' }} />
        ) : leagueList.length > 0 ? (
          <LeaguePicker
            selectedId={resolvedLeagueId}
            onSelect={setSelectedLeagueId}
            leagues={leagueList}
            onDeleteRequest={(l) => { setDeleteError(null); setPendingDelete(l); }}
            onLeaveRequest={(l) => { setLeaveError(null); setPendingLeave(l); }}
          />
        ) : (
          <Text tone="muted" style={{ fontSize: 14 }}>No leagues</Text>
        )}
      </View>

      {/* Tabs */}
      <SegmentedControl value={activeTab} onChange={setActiveTab} hasLiveMatches={hasLiveMatches} />

      {/* Content */}
      <View style={{ flex: 1, marginTop: 16 }}>
        {activeTab === 'leaderboard' && resolvedLeagueId !== '' && (
          <LeaderboardTab leagueId={resolvedLeagueId} currentUserId={currentUser?.id} />
        )}
        {activeTab === 'matches' && resolvedLeagueId !== '' && (
          <MatchesTab leagueId={resolvedLeagueId} currentUserId={currentUser?.id} />
        )}
        {activeTab === 'outrights' && resolvedLeagueId !== '' && (
          <OutrightsTab
            leagueId={resolvedLeagueId}
            tournamentId={tournamentId}
            currentUserId={currentUser?.id}
          />
        )}
      </View>

      <ConfirmSheet
        visible={pendingDelete !== null}
        eyebrow="DELETE LEAGUE · CONFIRM"
        title={pendingDelete ? `Disband ${pendingDelete.name}?` : ''}
        body={pendingDelete ? `This wipes the league for all ${pendingDelete.members} members. Can't be undone.` : ''}
        confirmLabel="Delete league"
        busy={deleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onCancel={() => { setPendingDelete(null); setDeleteError(null); }}
      />

      <ConfirmSheet
        visible={pendingLeave !== null}
        eyebrow="LEAVE LEAGUE · CONFIRM"
        title={pendingLeave ? `Leave ${pendingLeave.name}?` : ''}
        body="Your predictions stay, but you'll be off the leaderboard. Rejoin anytime with the code."
        confirmLabel="Leave league"
        busy={leaving}
        error={leaveError}
        onConfirm={handleConfirmLeave}
        onCancel={() => { setPendingLeave(null); setLeaveError(null); }}
      />
    </SafeAreaView>
  );
}

