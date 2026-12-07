import { NextResponse } from 'next/server';
import { VERIFIED_AWARDS, fetchLiveAwards } from '@/lib/ted';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const awards = await fetchLiveAwards(30);
    return NextResponse.json({ mode: 'live', source: 'TED', count: awards.length, awards });
  } catch (err) {
    // Fallback: only the 3 verified TED awards (tenders.md A1–A3).
    return NextResponse.json({
      mode: 'sample',
      source: 'TED',
      count: VERIFIED_AWARDS.length,
      sampleNote: 'Muestra verificada: 3 adjudicaciones reales del TED (02/11/2026).',
      error: err instanceof Error ? err.message : 'TED no disponible',
      awards: VERIFIED_AWARDS,
    });
  }
}
