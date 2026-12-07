import { deriveRegion } from './ted';
import type { PlacspSeed, Tender } from './types';

// Official PLACSP Atom syndication feed (sindicacion_643).
// Feed 1044 returned access errors — DO NOT use it.
// This feed is a heavy chronological chain of ~17 MB pages with
// <link rel="next"> to older pages; its own <updated> stopped at 30/11/2026.
export const PLACSP_FEED_URL =
  'https://contrataciondelestado.es/sindicacion/sindicacion_643/licitacionesPerfilesContratanteCompleto3.atom';

const MAX_PAGES = 3;
const UA = { 'User-Agent': 'RadarLicitaciones/1.0 (area-de-miembros; contacto via web)' };

function tag(xml: string, name: string): string | null {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1].trim() : null;
}

function stripTags(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractLink(entryXml: string): string | null {
  const m = entryXml.match(/<link[^>]*href=["']([^"']+)["']/i);
  return m ? m[1] : null;
}

function extractNext(feedXml: string): string | null {
  // <link href="..." rel="next"/> — href comes before rel in this feed.
  const m = feedXml.match(/<link[^>]*rel=["']next["'][^>]*>/i);
  if (!m) return null;
  const href = m[0].match(/href=["']([^"']+)["']/i);
  return href ? href[1] : null;
}

// "10029.15" -> 10029.15 ; "1.234.567,89" -> 1234567.89 ; "15344" -> 15344
export function parseEurNumber(raw: string): number | null {
  const s = raw.replace(/\s/g, '').replace(/€/g, '');
  if (!/^[0-9.,]+$/.test(s)) return null;
  let normalized: string;
  if (s.includes(',') && s.includes('.')) {
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else if (s.includes(',')) {
    normalized = s.replace(',', '.');
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    normalized = s; // decimal point, e.g. 10029.15
  } else {
    normalized = s.replace(/\./g, ''); // thousands separators
  }
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 && n < 1e12 ? n : null;
}

// Best-effort parsing of a CODICE/Atom entry. Only fields actually present
// in the feed are used; anything missing stays null / "Sin datos".
// Only Estado PUB ("Publicada") counts as open: EV is under evaluation,
// RES resolved, ADJ awarded, PRE preliminary.
export function parsePlacspFeed(xml: string): { feedUpdated: string | null; tenders: Tender[] } {
  const feedUpdatedRaw = tag(xml, 'updated');
  const feedUpdated = feedUpdatedRaw ? feedUpdatedRaw.slice(0, 10) : null;
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
  const tenders: Tender[] = [];

  for (const entry of entries) {
    const summaryRaw = tag(entry, 'summary') ?? '';
    const summary = stripTags(summaryRaw);
    const statusMatch = summary.match(/Estado:\s*([A-Z]+)/);
    if (statusMatch && statusMatch[1] !== 'PUB') continue;

    const titleRaw = tag(entry, 'title');
    const title = titleRaw ? stripTags(titleRaw) : '';
    if (!title) continue;

    const link = extractLink(entry);
    const entryId = tag(entry, 'id') ?? '';
    const idNum = entryId.match(/(\d+)\s*$/)?.[1];
    const id = idNum ? `PLACSP-${idNum}` : `PLACSP-${Buffer.from(link ?? title).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 24)}`;

    const buyerMatch = summary.match(/Órgano de Contratación:\s*(.+?)(?:;|$)/);
    const buyer = buyerMatch ? buyerMatch[1].trim() : 'Órgano no publicado';

    let valueEur: number | null = null;
    const importeMatch = summary.match(/Importe:\s*([0-9][0-9 .,]*[0-9])\s*EUR/i);
    if (importeMatch) valueEur = parseEurNumber(importeMatch[1]);
    if (valueEur == null) {
      const est = entry.match(/<cbc:EstimatedOverallContractAmount[^>]*>([\d.,]+)<\/cbc:EstimatedOverallContractAmount>/i);
      if (est) valueEur = parseEurNumber(est[1]);
    }

    let deadline: string | null = null;
    const dl = entry.match(/<cac:TenderSubmissionDeadlinePeriod>[\s\S]*?<cbc:EndDate>(\d{4}-\d{2}-\d{2})<\/cbc:EndDate>/i);
    if (dl) deadline = dl[1];

    const cityMatch = entry.match(/<cbc:CityName>([^<]+)<\/cbc:CityName>/i);
    const city = cityMatch ? cityMatch[1].trim() : null;

    const cpvMatch = entry.match(/<cbc:ItemClassificationCode[^>]*>(\d{8})<\/cbc:ItemClassificationCode>/i)
      || entry.match(/<cbc:ClassificationCode[^>]*CPV[^>]*>(\d{8})</i);
    const cpv = cpvMatch ? [cpvMatch[1]] : [];

    // Region: the nested parent parties name the province and region
    // (e.g. San Fernando > Cádiz > Andalucía).
    const parentNames = [...entry.matchAll(/<cac-place-ext:ParentLocatedParty>[\s\S]*?<cbc:Name>([^<]+)<\/cbc:Name>/gi)].map((m) => m[1]);
    const region = deriveRegion(`${parentNames.join(' ')} ${title} ${buyer} ${city ?? ''}`);

    tenders.push({
      id,
      source: 'PLACSP',
      title,
      buyer,
      city,
      region,
      valueEur,
      deadline,
      publicationDate: feedUpdated,
      cpv,
      url: link ?? 'https://contrataciondelestado.es/',
    });
  }
  return { feedUpdated, tenders };
}

export async function fetchPlacspPages(maxPages = MAX_PAGES): Promise<PlacspSeed> {
  const started = new Date().toISOString();
  let url: string | null = PLACSP_FEED_URL;
  let pagesFetched = 0;
  let feedUpdated: string | null = null;
  const all: Tender[] = [];
  const seen = new Set<string>();

  while (url && pagesFetched < maxPages) {
    const res = await fetch(url, {
      headers: { Accept: 'application/atom+xml, application/xml, text/xml, */*', ...UA },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`PLACSP feed responded ${res.status}`);
    const xml = await res.text();
    pagesFetched += 1;
    const parsed = parsePlacspFeed(xml);
    if (parsed.feedUpdated && !feedUpdated) feedUpdated = parsed.feedUpdated;
    for (const t of parsed.tenders) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      all.push(t);
    }
    url = extractNext(xml);
    if (url && !url.startsWith('http')) {
      url = new URL(url, PLACSP_FEED_URL).toString();
    }
  }

  return {
    generatedAt: started,
    feedUpdated,
    pagesFetched,
    tenders: all,
    note:
      'Cobertura parcial: solo las licitaciones publicadas (PUB) de las primeras páginas del feed PLACSP. ' +
      'El feed es una cadena cronológica pesada y su propia fecha se detuvo el 30/11/2026. ' +
      'Nunca se afirma aquí el total de licitaciones abiertas.',
  };
}

export function emptyPlacspSeed(error: string): PlacspSeed {
  return {
    generatedAt: new Date().toISOString(),
    feedUpdated: null,
    pagesFetched: 0,
    tenders: [],
    note: `No se pudo obtener el feed PLACSP: ${error}. Cobertura parcial: sin datos de PLACSP en esta sincronización.`,
  };
}
