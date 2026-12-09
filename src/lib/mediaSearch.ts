import type { WatchMediaType } from '@/domain/types';

export interface MediaSearchHit {
  id: string;
  title: string;
  mediaType: WatchMediaType;
  year?: string;
  posterUrl?: string;
}

interface TvMazeEntry {
  show?: {
    id?: number;
    name?: string;
    premiered?: string | null;
    image?: { medium?: string; original?: string } | null;
  };
}

interface ITunesResult {
  trackId?: number;
  trackName?: string;
  releaseDate?: string;
  artworkUrl100?: string;
}

function toHttps(url?: string | null): string | undefined {
  if (!url) return undefined;
  return url.startsWith('http://') ? url.replace(/^http:\/\//i, 'https://') : url;
}

/**
 * TVMaze (diziler) ve iTunes (filmler) üzerinden ücretsiz, API anahtarsız medya araması yapar.
 */
export async function searchMedia(
  query: string,
  typeFilter: 'all' | WatchMediaType = 'all',
): Promise<MediaSearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const encoded = encodeURIComponent(q);
  const hits: MediaSearchHit[] = [];

  const tasks: Promise<void>[] = [];

  if (typeFilter === 'all' || typeFilter === 'series') {
    tasks.push(
      fetch(`https://api.tvmaze.com/search/shows?q=${encoded}`)
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as TvMazeEntry[];
          for (const row of (json ?? []).slice(0, 6)) {
            const name = row.show?.name?.trim();
            if (!name) continue;
            hits.push({
              id: `tv_${row.show?.id ?? name}`,
              title: name,
              mediaType: 'series',
              year: row.show?.premiered ? row.show.premiered.slice(0, 4) : undefined,
              posterUrl: toHttps(row.show?.image?.medium ?? row.show?.image?.original),
            });
          }
        })
        .catch(() => {
          // ignore network failures gracefully
        }),
    );
  }

  if (typeFilter === 'all' || typeFilter === 'movie') {
    tasks.push(
      fetch(`https://itunes.apple.com/search?term=${encoded}&media=movie&country=tr&limit=6`)
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as { results?: ITunesResult[] };
          for (const row of json?.results ?? []) {
            const name = row.trackName?.trim();
            if (!name) continue;
            hits.push({
              id: `mv_${row.trackId ?? name}`,
              title: name,
              mediaType: 'movie',
              year: row.releaseDate ? row.releaseDate.slice(0, 4) : undefined,
              posterUrl: toHttps(row.artworkUrl100?.replace('100x100bb', '300x300bb')),
            });
          }
        })
        .catch(() => {
          // ignore network failures gracefully
        }),
    );
  }

  await Promise.all(tasks);
  return hits;
}
