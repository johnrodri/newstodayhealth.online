import { NextResponse } from 'next/server';
import { emptyPlacspSeed, fetchPlacspPages } from '@/lib/placsp';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

// Daily cron on Vercel Hobby runs at most once a day (vercel.json:
// "0 6 * * *"). The 15-minute sync of the earlier Muse version is NOT
// possible on the Hobby tier — the UI says so honestly.
export async function GET() {
  try {
    const seed = await fetchPlacspPages(3);
    const cities = new Set(seed.tenders.map((t) => t.city).filter(Boolean)).size;
    return NextResponse.json({
      ...seed,
      coverage: {
        syncedTenders: seed.tenders.length,
        citiesCovered: cities,
        partial: true,
        feedStoppedAt: seed.feedUpdated ?? '30/11/2026',
      },
    });
  } catch (err) {
    const seed = emptyPlacspSeed(err instanceof Error ? err.message : 'Feed no disponible');
    return NextResponse.json({ ...seed, coverage: { syncedTenders: 0, citiesCovered: 0, partial: true, feedStoppedAt: '30/11/2026' } });
  }
}
