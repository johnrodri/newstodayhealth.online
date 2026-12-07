import { NextResponse } from 'next/server';
import { fetchLiveTenders, sampleTenders } from '@/lib/ted';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const tenders = await fetchLiveTenders(100);
    return NextResponse.json({ mode: 'live', source: 'TED', count: tenders.length, tenders });
  } catch (err) {
    // Fallback: real 60-tender TED sample — clearly labelled, never as live.
    const tenders = sampleTenders();
    return NextResponse.json({
      mode: 'sample',
      source: 'TED',
      count: tenders.length,
      sampleDate: '04/12/2026',
      error: err instanceof Error ? err.message : 'TED no disponible',
      tenders,
    });
  }
}
