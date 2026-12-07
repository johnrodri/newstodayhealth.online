// Build-time PLACSP seed: fetches at most the first 2 pages of the
// official Atom feed (sindicacion_643) and writes public/data/placsp-seed.json.
// Self-contained Node (no deps, no TS imports) so `node` can run it directly.
// It MUST never fail the build: on any error it writes an empty seed with
// an honest error note. Run via `prebuild` (npm run build triggers it).
//
// Parsing (CODICE/Atom): entry <id> is unique; summary carries
// "Órgano de Contratación: …; Importe: N EUR; Estado: PUB"; deadline is
// <cac:TenderSubmissionDeadlinePeriod><cbc:EndDate>; city is <cbc:CityName>;
// CPV is <cbc:ItemClassificationCode>; region comes from the nested
// ParentLocatedParty names (province > region). Only Estado PUB
// ("Publicada") counts as open — EV/RES/ADJ are not open tenders.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FEED_URL =
  'https://contrataciondelestado.es/sindicacion/sindicacion_643/licitacionesPerfilesContratanteCompleto3.atom';
const UA = 'RadarLicitaciones/1.0 (area-de-miembros)';

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, '..', 'public', 'data', 'placsp-seed.json');

const REGION_ALIASES = [
  ['Galicia', ['galicia']],
  ['Asturias', ['asturias', 'principado de asturias']],
  ['Cantabria', ['cantabria']],
  ['País Vasco', ['país vasco', 'pais vasco', 'euskadi', 'bizkaia', 'gipuzkoa', 'álava', 'alava']],
  ['Navarra', ['navarra']],
  ['La Rioja', ['la rioja']],
  ['Aragón', ['aragón', 'aragon']],
  ['Comunidad de Madrid', ['comunidad de madrid']],
  ['Castilla y León', ['castilla y león', 'castilla y leon']],
  ['Castilla-La Mancha', ['castilla-la mancha', 'castilla la mancha']],
  ['Extremadura', ['extremadura']],
  ['Cataluña', ['cataluña', 'catalunya', 'cataluña']],
  ['Comunitat Valenciana', ['comunitat valenciana', 'comunidad valenciana', 'valencia']],
  ['Illes Balears', ['illes balears', 'baleares', 'mallorca']],
  ['Andalucía', ['andalucía', 'andalucia']],
  ['Región de Murcia', ['región de murcia', 'region de murcia']],
  ['Ceuta', ['ceuta']],
  ['Melilla', ['melilla']],
  ['Canarias', ['canarias', 'canaria']],
];
function deriveRegion(text) {
  const hay = ` ${text.toLowerCase()} `;
  for (const [region, kws] of REGION_ALIASES) {
    for (const kw of kws) if (hay.includes(kw)) return region;
  }
  return 'Sin datos';
}

function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1].trim() : null;
}
function stripTags(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}
function extractLink(entryXml) {
  const m = entryXml.match(/<link[^>]*href=["']([^"']+)["']/i);
  return m ? m[1] : null;
}
function extractNext(feedXml) {
  const m = feedXml.match(/<link[^>]*rel=["']next["'][^>]*>/i);
  if (!m) return null;
  const href = m[0].match(/href=["']([^"']+)["']/i);
  return href ? href[1] : null;
}
function parseEurNumber(raw) {
  const s = raw.replace(/\s/g, '').replace(/€/g, '');
  if (!/^[0-9.,]+$/.test(s)) return null;
  let normalized;
  if (s.includes(',') && s.includes('.')) normalized = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) normalized = s.replace(',', '.');
  else if (/^\d+\.\d{1,2}$/.test(s)) normalized = s;
  else normalized = s.replace(/\./g, '');
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 && n < 1e12 ? n : null;
}
function parseFeed(xml) {
  const updatedRaw = tag(xml, 'updated');
  const feedUpdated = updatedRaw ? updatedRaw.slice(0, 10) : null;
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
  const tenders = [];
  for (const entry of entries) {
    const summary = stripTags(tag(entry, 'summary') ?? '');
    const statusMatch = summary.match(/Estado:\s*([A-Z]+)/);
    if (statusMatch && statusMatch[1] !== 'PUB') continue;
    const title = stripTags(tag(entry, 'title') ?? '');
    if (!title) continue;
    const link = extractLink(entry);
    const entryId = tag(entry, 'id') ?? '';
    const idNum = entryId.match(/(\d+)\s*$/)?.[1];
    const id = idNum ? `PLACSP-${idNum}` : `PLACSP-${Buffer.from(link ?? title).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 24)}`;
    const buyerMatch = summary.match(/Órgano de Contratación:\s*(.+?)(?:;|$)/);
    const buyer = buyerMatch ? buyerMatch[1].trim() : 'Órgano no publicado';
    let valueEur = null;
    const importeMatch = summary.match(/Importe:\s*([0-9][0-9 .,]*[0-9])\s*EUR/i);
    if (importeMatch) valueEur = parseEurNumber(importeMatch[1]);
    if (valueEur == null) {
      const est = entry.match(/<cbc:EstimatedOverallContractAmount[^>]*>([\d.,]+)<\/cbc:EstimatedOverallContractAmount>/i);
      if (est) valueEur = parseEurNumber(est[1]);
    }
    let deadline = null;
    const dl = entry.match(/<cac:TenderSubmissionDeadlinePeriod>[\s\S]*?<cbc:EndDate>(\d{4}-\d{2}-\d{2})<\/cbc:EndDate>/i);
    if (dl) deadline = dl[1];
    const cityMatch = entry.match(/<cbc:CityName>([^<]+)<\/cbc:CityName>/i);
    const city = cityMatch ? cityMatch[1].trim() : null;
    const cpvMatch = entry.match(/<cbc:ItemClassificationCode[^>]*>(\d{8})<\/cbc:ItemClassificationCode>/i);
    const cpv = cpvMatch ? [cpvMatch[1]] : [];
    const parentNames = [...entry.matchAll(/<cac-place-ext:ParentLocatedParty>[\s\S]*?<cbc:Name>([^<]+)<\/cbc:Name>/gi)].map((m) => m[1]);
    const region = deriveRegion(`${parentNames.join(' ')} ${title} ${buyer} ${city ?? ''}`);
    tenders.push({ id, source: 'PLACSP', title, buyer, city, region, valueEur, deadline, publicationDate: feedUpdated, cpv, url: link ?? 'https://contrataciondelestado.es/' });
  }
  return { feedUpdated, tenders };
}

function emptySeed(error) {
  return {
    generatedAt: new Date().toISOString(),
    feedUpdated: null,
    pagesFetched: 0,
    tenders: [],
    note: `No se pudo obtener el feed PLACSP: ${error}. Cobertura parcial: sin datos de PLACSP en esta sincronización.`,
  };
}

async function main() {
  try {
    const started = new Date().toISOString();
    let url = FEED_URL;
    let pagesFetched = 0;
    let feedUpdated = null;
    const all = [];
    const seen = new Set();
    while (url && pagesFetched < 2) {
      const res = await fetch(url, {
        headers: { Accept: 'application/atom+xml, application/xml, text/xml, */*', 'User-Agent': UA },
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) throw new Error(`PLACSP feed responded ${res.status}`);
      const xml = await res.text();
      pagesFetched += 1;
      const parsed = parseFeed(xml);
      if (parsed.feedUpdated && !feedUpdated) feedUpdated = parsed.feedUpdated;
      for (const t of parsed.tenders) {
        if (seen.has(t.id)) continue;
        seen.add(t.id);
        all.push(t);
      }
      url = extractNext(xml);
      if (url && !url.startsWith('http')) url = new URL(url, FEED_URL).toString();
    }
    const seed = {
      generatedAt: started,
      feedUpdated,
      pagesFetched,
      tenders: all,
      note: 'Cobertura parcial: solo las licitaciones publicadas (PUB) de las primeras páginas del feed PLACSP. El feed es una cadena cronológica pesada y su propia fecha se detuvo el 30/11/2026. Nunca se afirma aquí el total de licitaciones abiertas.',
    };
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(seed, null, 2), 'utf8');
    console.log(`[placsp-seed] ${seed.tenders.length} tenders, ${seed.pagesFetched} pages, feedUpdated=${seed.feedUpdated ?? 'null'}`);
  } catch (err) {
    // The feed is slow/flaky (~5 MB pages): never destroy a good previous
    // seed because of one failed fetch. Only write an empty seed when there
    // is no previous seed file with tenders.
    try {
      const prev = JSON.parse(readFileSync(outPath, 'utf8'));
      if (prev?.tenders?.length) {
        console.log(`[placsp-seed] fetch failed (${err instanceof Error ? err.message : String(err)}); kept previous seed with ${prev.tenders.length} tenders.`);
        return;
      }
    } catch { /* no usable previous seed — fall through to empty seed */ }
    const seed = emptySeed(err instanceof Error ? err.message : String(err));
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(seed, null, 2), 'utf8');
    console.log(`[placsp-seed] feed unavailable (${seed.note}); wrote empty seed so the build can continue.`);
  }
}

main();
