import sampleRaw from '../data/ted-sample.json';
import type { Award, Tender } from './types';

// ---------------------------------------------------------------------------
// Region derivation: the TED sample has no region field, so we derive it
// from title/buyer text when possible. Anything unmatched is "Sin datos".
// ---------------------------------------------------------------------------
const REGION_KEYWORDS: [string, string[]][] = [
  ['Galicia', ['galicia', 'galego', 'gallego', 'coruña', 'coruna', 'vigo', 'ourense', 'orense', 'lugo', 'pontevedra', 'santiago de compostela', 'ferrol']],
  ['Asturias', ['asturias', 'asturiano', 'oviedo', 'gijón', 'gijon', 'aviles', 'principado de asturias']],
  ['Cantabria', ['cantabria', 'santander', 'cántabra', 'cantabra']],
  ['País Vasco', ['país vasco', 'pais vasco', 'euskadi', 'bizkaia', 'vizcaya', 'gipuzkoa', 'guipúzcoa', 'guipuzcoa', 'álava', 'alava', 'bilbao', 'donostia', 'san sebastián', 'san sebastian', 'vitoria', 'hernani']],
  ['Navarra', ['navarra', 'pamplona']],
  ['La Rioja', ['la rioja', 'logroño', 'logrono']],
  ['Aragón', ['aragón', 'aragon', 'zaragoza', 'huesca', 'teruel']],
  ['Comunidad de Madrid', ['comunidad de madrid', 'madrid']],
  ['Castilla y León', ['castilla y león', 'castilla y leon', 'valladolid', 'burgos', 'segovia', 'salamanca', 'león', 'leon', 'palencia', 'soria', 'zamora', 'ávila', 'avila']],
  ['Castilla-La Mancha', ['castilla-la mancha', 'castilla la mancha', 'toledo', 'albacete', 'cuenca', 'guadalajara', 'ciudad real']],
  ['Extremadura', ['extremadura', 'badajoz', 'cáceres', 'caceres', 'mérida', 'merida']],
  ['Cataluña', ['cataluña', 'catalunya', 'catalunya', 'catalan', 'català', 'barcelona', 'girona', 'gerona', 'lleida', 'lérida', 'tarragona', 'cornellà', 'cornella', 'terrassa', 'cataluña']],
  ['Comunitat Valenciana', ['comunitat valenciana', 'comunidad valenciana', 'valencia', 'valència', 'alicante', 'alacant', 'castellón', 'castellon', 'elche', 'banyeres de mariola']],
  ['Illes Balears', ['illes balears', 'baleares', 'mallorca', 'menorca', 'ibiza', 'palma de mallorca', 'vilafranca de bonany']],
  ['Andalucía', ['andalucía', 'andalucia', 'sevilla', 'málaga', 'malaga', 'granada', 'córdoba', 'cordoba', 'jaén', 'jaen', 'huelva', 'almería', 'almeria', 'cádiz', 'cadiz', 'jerez']],
  ['Región de Murcia', ['región de murcia', 'region de murcia', 'murcia', 'cartagena', 'lorca']],
  ['Ceuta', ['ceuta']],
  ['Melilla', ['melilla']],
  ['Canarias', ['canarias', 'canaria', 'tenerife', 'gran canaria', 'las palmas', 'lanzarote', 'fuerteventura', 'la palma']],
];

export function deriveRegion(text: string): string {
  const hay = ` ${text.toLowerCase()} `;
  for (const [region, keywords] of REGION_KEYWORDS) {
    for (const kw of keywords) {
      if (hay.includes(kw)) return region;
    }
  }
  return 'Sin datos';
}

// City is only a best-effort extraction from the text; the UI filters by
// region, not by city (city is searchable via text search).
export function deriveCity(text: string): string | null {
  const cities = [
    'Madrid', 'Barcelona', 'Valencia', 'València', 'Sevilla', 'Zaragoza', 'Málaga', 'Murcia',
    'Bilbao', 'Alicante', 'Córdoba', 'Valladolid', 'Vigo', 'Gijón', 'L’Hospitalet', 'A Coruña',
    'Vitoria', 'Granada', 'Elche', 'Oviedo', 'Badalona', 'Cartagena', 'Terrassa', 'Jerez',
    'Sabadell', 'Móstoles', 'Santa Cruz de Tenerife', 'Pamplona', 'Almería', 'Alcalá de Henares',
    'Fuenlabrada', 'Leganés', 'Donostia', 'Santander', 'Burgos', 'Castellón', 'Alcorcón',
    'Getafe', 'Salamanca', 'Logroño', 'Huelva', 'Badajoz', 'Tarragona', 'León', 'Lleida',
    'Marbella', 'Cádiz', 'Dos Hermanas', 'Torrejón de Ardoz', 'Parla', 'Mataró', 'Algeciras',
    'Santa Coloma de Gramenet', 'Jaén', 'Alcázar de San Juan', 'Tenerife', 'Las Palmas',
    'Collado Villalba', 'Oleiros', 'Cornellà', 'Sevilla la Nueva', 'Segovia', 'Guadalajara',
  ];
  const lower = text.toLowerCase();
  for (const city of cities) {
    if (lower.includes(city.toLowerCase())) return city;
  }
  return null;
}

export function toDateOnly(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const m = iso.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

// ---------------------------------------------------------------------------
// Bundled real sample (60 TED tenders, 04/12/2026)
// ---------------------------------------------------------------------------
interface SampleRow {
  publication_number: string;
  title_es: string;
  buyer: string;
  publication_date: string;
  deadline: string | null;
  cpv: string[];
  url: string;
}

export function sampleTenders(): Tender[] {
  const rows = sampleRaw as SampleRow[];
  return rows.map((r) => {
    const text = `${r.title_es} ${r.buyer}`;
    return {
      id: `TED-${r.publication_number}`,
      source: 'TED' as const,
      title: r.title_es,
      buyer: r.buyer,
      city: deriveCity(text),
      region: deriveRegion(text),
      valueEur: null, // the sample carries no value field — never invent one
      deadline: toDateOnly(r.deadline),
      publicationDate: toDateOnly(r.publication_date),
      cpv: r.cpv ?? [],
      url: r.url,
    };
  });
}

// ---------------------------------------------------------------------------
// Live TED API (server-side only — the TED API sends no CORS header)
// ---------------------------------------------------------------------------
const TED_API = 'https://api.ted.europa.eu/v3/notices/search';

function pickLang(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    const first = value.find((v) => typeof v === 'string');
    return typeof first === 'string' ? first : '';
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of ['spa', 'es', 'eng', 'en']) {
      const v = obj[key];
      if (typeof v === 'string') return v;
      if (Array.isArray(v)) {
        const first = v.find((x) => typeof x === 'string');
        if (typeof first === 'string') return first;
      }
    }
    for (const v of Object.values(obj)) {
      if (typeof v === 'string') return v;
      if (Array.isArray(v)) {
        const first = v.find((x) => typeof x === 'string');
        if (typeof first === 'string') return first;
      }
    }
  }
  return '';
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return [...new Set(value.map((v) => String(v)))];
  if (typeof value === 'string') return [value];
  return [];
}

// Deadline comes back as an array (one per lot). The earliest lot deadline
// is what matters for urgency.
function pickEarliestDate(value: unknown): string | null {
  const dates = asStringArray(value)
    .map((d) => toDateOnly(d))
    .filter((d): d is string => d != null);
  if (dates.length === 0) return null;
  return dates.sort()[0];
}

export async function fetchLiveTenders(limit = 100): Promise<Tender[]> {
  // TED v3 Search API: page size is a TOP-LEVEL `limit` (max 250);
  // `pagination: {page, size}` is ignored (default 10/page). Use
  // paginationMode ITERATION + iterationNextToken for more than one page.
  const fields = [
    'publication-number',
    'notice-title',
    'buyer-name',
    'classification-cpv',
    'publication-date',
    'deadline-receipt-tender-date-lot',
    'notice-type',
  ];
  const notices: Record<string, unknown>[] = [];
  let token: string | null = null;
  for (let page = 0; page < 2 && notices.length < limit; page += 1) {
    const body: Record<string, unknown> = {
      // Newest first: sorting by deadline here returns ancient notices first
      // (deadline sort is ascending-only in TED's grammar and covers old
      // lots). The frontend re-sorts by deadline with past deadlines last.
      query: 'buyer-country IN (ESP) AND form-type=competition SORT BY publication-number DESC',
      // NOTE: TED's expert-query grammar accepts DESC or no direction, but
      // rejects an explicit ASC (400 QUERY_SYNTAX_ERROR).
      fields,
      limit: Math.min(limit, 250),
      scope: 'ACTIVE',
      paginationMode: 'ITERATION',
    };
    if (token) body.iterationNextToken = token;
    const res = await fetch(TED_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`TED API responded ${res.status}`);
    const json = (await res.json()) as { notices?: Record<string, unknown>[]; iterationNextToken?: string | null };
    const batch = json.notices ?? [];
    if (!Array.isArray(batch) || batch.length === 0) break;
    notices.push(...batch);
    token = json.iterationNextToken ?? null;
    if (!token) break;
  }
  if (notices.length === 0) throw new Error('TED API returned no notices');
  return notices.slice(0, limit).map((n) => {
    const pub = String(n['publication-number'] ?? '');
    const title = pickLang(n['notice-title']) || 'Aviso sin título';
    const buyer = pickLang(n['buyer-name']) || 'Órgano no publicado';
    const text = `${title} ${buyer}`;
    const deadlineRaw = n['deadline-receipt-tender-date-lot'];
    const deadline = pickEarliestDate(deadlineRaw);
    return {
      id: `TED-${pub}`,
      source: 'TED' as const,
      title,
      buyer,
      city: deriveCity(text),
      region: deriveRegion(text),
      valueEur: null, // estimated value is not requested; never invent one
      deadline,
      publicationDate: toDateOnly(typeof n['publication-date'] === 'string' ? n['publication-date'] : null),
      cpv: asStringArray(n['classification-cpv']),
      url: pub ? `https://ted.europa.eu/es/notice/-/detail/${pub}` : 'https://ted.europa.eu/',
    };
  });
}

// Verified TED awards (tenders.md A1–A3) — the only seeded winners.
export const VERIFIED_AWARDS: Award[] = [
  {
    id: 'TED-757188-2026',
    title: 'Suministro de energía eléctrica con garantía de origen 100% renovable',
    buyer: 'Universidad Miguel Hernández de Elche',
    winner: 'IBERDROLA CLIENTES, S.A.U. (Alicante)',
    valueEur: 4957640.16,
    publicationDate: '2026-11-02',
    url: 'https://ted.europa.eu/es/notice/-/detail/757188-2026',
  },
  {
    id: 'TED-757006-2026',
    title: 'Suministro de ascensores',
    buyer: 'Hospital Universitario Puerta del Mar (Cádiz)',
    winner: 'SCHINDLER, S.A. (Zaragoza)',
    valueEur: 585791.32,
    publicationDate: '2026-11-02',
    url: 'https://ted.europa.eu/es/notice/-/detail/757006-2026',
  },
  {
    id: 'TED-757134-2026',
    title: 'Mantenimiento preventivo, correctivo y técnico-legal de ascensores',
    buyer: 'Barcelona de Serveis Municipals (BSM) y Cementiris de Barcelona',
    winner: 'ORONA S.COOP. (Hernani)',
    valueEur: 531752.76,
    publicationDate: '2026-11-02',
    url: 'https://ted.europa.eu/es/notice/-/detail/757134-2026',
  },
];

export async function fetchLiveAwards(limit = 30): Promise<Award[]> {
  const body = {
    query: 'buyer-country IN (ESP) AND form-type=result SORT BY publication-number DESC',
    // Only fields the TED v3 API actually supports: 'awarded-to',
    // 'awarded-value', 'value-lot' and 'result-value' all return 400.
    // 'winner-name' is the winner; 'BT-711-LotResult' is the awarded lot
    // value (summed across lots when present). Never fall back to
    // 'estimated-value-lot' here — that is an estimate, not an award.
    fields: [
      'publication-number',
      'notice-title',
      'buyer-name',
      'publication-date',
      'winner-name',
      'tendering-party-name',
      'BT-711-LotResult',
    ],
    limit: Math.min(limit, 250),
    scope: 'ACTIVE',
  };
  const res = await fetch(TED_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`TED API responded ${res.status}`);
  const json = (await res.json()) as { notices?: Record<string, unknown>[] };
  const notices = json.notices ?? [];
  const awards: Award[] = [];
  for (const n of notices) {
    const pub = String(n['publication-number'] ?? '');
    if (!pub) continue;
    // Winner name: try several plausible field names; only accept a real string.
    const winnerRaw = n['winner-name'] ?? n['tendering-party-name'] ?? null;
    const winner = pickLang(winnerRaw);
    if (!winner) continue; // never invent a winner name
    // Awarded value: sum of BT-711-LotResult across lots; null when the
    // notice does not publish one.
    let valueEur: number | null = null;
    const lotValues = asStringArray(n['BT-711-LotResult'])
      .map((v) => Number(v.replace(/[^0-9.,-]/g, '').replace(',', '.')))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (lotValues.length > 0) valueEur = lotValues.reduce((a, b) => a + b, 0);
    awards.push({
      id: `TED-${pub}`,
      title: pickLang(n['notice-title']) || 'Adjudicación sin título',
      buyer: pickLang(n['buyer-name']) || 'Órgano no publicado',
      winner,
      valueEur,
      publicationDate: toDateOnly(typeof n['publication-date'] === 'string' ? n['publication-date'] : null),
      url: `https://ted.europa.eu/es/notice/-/detail/${pub}`,
    });
  }
  if (awards.length === 0) throw new Error('TED API returned no awards with a winner name');
  return awards;
}
