import { createClient, type Session, type User } from '@supabase/supabase-js';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';
import { totalPower, type OwnedDragon, type PlayerState } from './game';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type { Session, User };

export async function signUpEmail(email: string, password: string, displayName: string) {
  return supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: window.location.origin + window.location.pathname,
    },
  });
}

export async function signInEmail(email: string, password: string) {
  return supabase.auth.signInWithPassword({ email, password });
}

export async function signInGoogle() {
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + window.location.pathname },
  });
}

export async function resetPassword(email: string) {
  return supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + window.location.pathname,
  });
}

export async function signOut() {
  return supabase.auth.signOut();
}

export async function loadCloudState(userId: string): Promise<PlayerState | null> {
  const { data, error } = await supabase
    .from('player_state')
    .select('state, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data.state as PlayerState;
}

export async function saveCloudState(userId: string, state: PlayerState): Promise<boolean> {
  const now = new Date().toISOString();
  const { error } = await supabase.from('player_state').upsert(
    { user_id: userId, state, updated_at: now },
    { onConflict: 'user_id' },
  );
  if (error) return false;

  // Mirror profile + arena defense team so other real players can face you.
  const teamDragons = state.team
    .map((uid) => state.dragons.find((d) => d.uid === uid))
    .filter((d): d is OwnedDragon => Boolean(d));
  await supabase.from('profiles').upsert(
    {
      id: userId,
      display_name: state.displayName,
      arena_rating: state.arenaRating,
      power: totalPower(state),
      campaign_cleared: state.campaignCleared,
      updated_at: now,
    },
    { onConflict: 'id' },
  );
  await supabase.from('arena_defense').upsert(
    {
      user_id: userId,
      display_name: state.displayName,
      arena_rating: state.arenaRating,
      team: teamDragons,
      updated_at: now,
    },
    { onConflict: 'user_id' },
  );
  // Mirror owned dragons (best effort).
  if (state.dragons.length) {
    await supabase.from('player_dragons').upsert(
      state.dragons.map((d) => ({
        user_id: userId,
        client_uid: d.uid,
        species_id: d.speciesId,
        name: d.name,
        level: d.level,
        stars: d.stars,
        data: d,
        updated_at: now,
      })),
      { onConflict: 'user_id,client_uid' },
    );
  }
  return true;
}

export interface LeaderboardRow {
  display_name: string;
  arena_rating: number;
  power: number;
  campaign_cleared: number;
}

export async function fetchLeaderboard(): Promise<LeaderboardRow[]> {
  const { data, error } = await supabase
    .from('leaderboard')
    .select('display_name, arena_rating, power, campaign_cleared')
    .limit(50);
  if (error || !data) return [];
  return data as LeaderboardRow[];
}

export interface ArenaOpponent {
  user_id: string;
  display_name: string;
  arena_rating: number;
  team: OwnedDragon[];
}

export async function fetchArenaOpponents(myUserId: string | null, myRating: number): Promise<ArenaOpponent[]> {
  let query = supabase
    .from('arena_defense')
    .select('user_id, display_name, arena_rating, team')
    .gte('arena_rating', myRating - 350)
    .lte('arena_rating', myRating + 350)
    .limit(20);
  if (myUserId) query = query.neq('user_id', myUserId);
  const { data, error } = await query;
  if (error || !data) return [];
  return (data as ArenaOpponent[]).filter((o) => Array.isArray(o.team) && o.team.length > 0);
}
