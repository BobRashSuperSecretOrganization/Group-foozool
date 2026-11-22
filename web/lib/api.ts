export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export type Overview = {
  metrics: Record<string, number>;
  monthly_posts: { month: string; posts: number }[];
  top_tracks: { artists: string | null; title: string; n_posts: number; n_posters: number; reactions: number; genre: string | null }[];
  top_loved_tracks?: { artists: string | null; title: string; reactions: number; n_posts: number; genre: string | null }[];
  date_range?: { start?: string; end?: string };
  top_artists?: { artist: string; posts: number }[];
  reaction_emojis?: { emoji: string; count: number }[];
};
export type Track = { id: number; artist: string | null; artists?: string | null; title: string; genre: string | null; subgenre: string | null; language_name: string | null; release_year: number | null; n_posts: number; n_posters: number; reactions: number; match_status: string | null; match_score?: number | null; popularity?: number | null };
export type Person = { id: string; display_name: string | null; n_posts: number; n_reactions_given: number; reactions_received: number; reactions_per_post: number | null; n_messages?: number; taste_x?: number | null; taste_y?: number | null; taste_genre?: string | null };
export type PersonDetail = { public_id: string; display_name: string; posts: number; reactions: number; genres_posted: Record<string, number>; genres_liked: Record<string, number>; languages_posted: Record<string, number>; decades_posted: Record<string, number>; top_artists_posted: Record<string, number>; top_artists_liked: Record<string, number>; median_popularity: number | null; emoji: Record<string, number>; hours: Record<string, number>; taste_x?: number | null; taste_y?: number | null; taste_genre?: string | null };
export type Event = { name: string; kind: string; start: string; end: string };
export type TimeShare = { month: string; category: string; share: number; posts?: number };
export type TimeData = { heatmap: { weekday: string; values: number[] }[]; genre_share: TimeShare[]; weekday_posts: { weekday: string; posts: number }[]; jalali_month_posts: { jmonth_name: string; posts: number }[]; events: Event[]; comparison?: { [key: string]: string | number }[] };
export type GraphData = { metrics: Record<string, number>; mantel: { r: number | null; p: number | null }; nodes: { id: string; name: string; weight: number; community: number | null; x?: number; y?: number }[]; edges: { source: string; target: string; weight: number }[]; centrality: Record<string, unknown>[] };
export type TheoryData = { note: string; n_posts: number; n_users: number; rows: number; model: { predictor: string; odds_ratio: number; ci_low: number; ci_high: number }[]; by_quintile: { taste_quintile: string; reaction_rate: number; pairs: number }[]; observed_coef: number | null; null_coefs: number[] };
export type QualityData = { coverage_pct: Record<string, number>; review_queue: Record<string, unknown>[]; attribution?: string[]; counts?: { reactions_attributed_pct?: number; [key: string]: unknown } };
export type AnalyticsResponse = { limitations: string[]; data: Record<string, unknown> };
export type CatalogSummary = { data: { genre_posts: { genre: string; posts: number }[]; language_posts: { language_name: string; posts: number }[]; release_year: { release_year: number; posts: number }[]; subgenres: { subgenre: string; genre: string; posts: number }[] } };
export type ListResponse<T> = { items: T[]; total: number; offset?: number; limit?: number; has_more?: boolean; dataset_version?: string };
export type Metadata = { dataset_version?: string; generated_at?: string; analysis_version?: string; public_mode?: boolean; attribution?: string[]; date_range?: { start?: string; end?: string } };
export type SearchResponse = { artists: { artist: string; tracks: number; posts: number; posters: number; reactions: number }[]; songs: { id: number; title: string; artists: string | null; genre: string | null; n_posts: number; reactions: number }[]; people: { id: string; display_name: string; n_posts: number; n_reactions_given: number }[] };
export type ArtistDetail = { artist: { name: string; tracks: number; posts: number; posters: number; reactions: number; first_posted: string | null; last_posted: string | null }; songs: { id: number; title: string; artists: string | null; genre: string | null; language_name: string | null; release_year: number | null; n_posts: number; reactions: number }[]; genres: { genre: string; posts: number }[]; languages: { language: string; posts: number }[]; years: { release_year: number; posts: number }[]; monthly: { month: string; posts: number }[]; collaborators: { artist: string; tracks: number }[] };
export type SongDetail = { track: Track & { featuring?: string | null; duration_s?: number | null; bpm?: number | null; popularity?: number | null }; activity: { posts: number; posters: number; reactions: number; first_posted: string | null; last_posted: string | null; monthly: { month: string; posts: number }[] }; artists: { artist: string; role: string }[]; people: { id: string; display_name: string; posts: number }[]; reaction_breakdown: { emoji: string; count: number }[]; related: { id: number; title: string; artists: string | null; n_posts: number; reactions: number }[] };

export async function getApi<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { headers: { Accept: "application/json" }, cache: "no-store", signal });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json() as Promise<T>;
}
