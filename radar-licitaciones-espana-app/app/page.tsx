'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CHECKLIST_ITEMS } from '@/lib/checklist';
import { CPV_SECTORS, REGIONS, daysToDeadline, formatDateEs, formatEur, sectorLabel } from '@/lib/constants';
import { assessBid } from '@/lib/scoring';
import {
  CHECKLIST_KEY,
  FAVORITES_KEY,
  PLACSP_CACHE_KEY,
  PROFILE_KEY,
  SAVED_SEARCHES_KEY,
  type Award,
  type CompanyProfile,
  type PlacspSeed,
  type SavedSearch,
  type Tender,
} from '@/lib/types';

type Tab = 'radar' | 'favoritos' | 'ganadores' | 'empresa';
type Mode = 'live' | 'sample' | 'loading' | 'error';

const PAGE_SIZE = 15;

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function Page() {
  const [tab, setTab] = useState<Tab>('radar');
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [mode, setMode] = useState<Mode>('loading');
  const [modeError, setModeError] = useState('');
  const [placsp, setPlacsp] = useState<Tender[]>([]);
  const [placspInfo, setPlacspInfo] = useState<PlacspSeed | null>(null);
  const [placspSyncing, setPlacspSyncing] = useState(false);
  const [placspSyncMsg, setPlacspSyncMsg] = useState('');
  const [awards, setAwards] = useState<Award[]>([]);
  const [awardsMode, setAwardsMode] = useState<Mode>('loading');

  const [query, setQuery] = useState('');
  const [sector, setSector] = useState('');
  const [region, setRegion] = useState('');
  const [minValue, setMinValue] = useState('');
  const [maxValue, setMaxValue] = useState('');
  const [deadlineDays, setDeadlineDays] = useState('');
  const [sort, setSort] = useState('deadline');
  const [page, setPage] = useState(1);

  const [favorites, setFavorites] = useState<string[]>([]);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [savedName, setSavedName] = useState('');
  const [profile, setProfile] = useState<CompanyProfile>({ name: '', nif: '', sector: '', region: '' });
  const [checklist, setChecklist] = useState<Record<string, string[]>>({});
  const [openBid, setOpenBid] = useState<string | null>(null);
  const [openChecklist, setOpenChecklist] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Load localStorage state once.
  useEffect(() => {
    setFavorites(loadJSON<string[]>(FAVORITES_KEY, []));
    setSavedSearches(loadJSON<SavedSearch[]>(SAVED_SEARCHES_KEY, []));
    setProfile(loadJSON<CompanyProfile>(PROFILE_KEY, { name: '', nif: '', sector: '', region: '' }));
    setChecklist(loadJSON<Record<string, string[]>>(CHECKLIST_KEY, {}));
    setLoaded(true);
  }, []);

  useEffect(() => { if (loaded) localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); }, [favorites, loaded]);
  useEffect(() => { if (loaded) localStorage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(savedSearches)); }, [savedSearches, loaded]);
  useEffect(() => { if (loaded) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); }, [profile, loaded]);
  useEffect(() => { if (loaded) localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checklist)); }, [checklist, loaded]);

  // Live TED tenders (server route; falls back to the real sample).
  useEffect(() => {
    fetch('/api/tenders')
      .then((r) => r.json())
      .then((d: { mode: string; tenders: Tender[]; error?: string }) => {
        setTenders(d.tenders ?? []);
        setMode(d.mode === 'live' ? 'live' : 'sample');
        if (d.error) setModeError(d.error);
      })
      .catch((e: Error) => {
        setMode('error');
        setModeError(e.message);
      });
  }, []);

  // PLACSP seed (build-time) + cached sync result.
  useEffect(() => {
    fetch('/data/placsp-seed.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PlacspSeed | null) => {
        if (d) {
          setPlacspInfo(d);
          setPlacsp(d.tenders ?? []);
        }
      })
      .catch(() => undefined);
    const cached = loadJSON<PlacspSeed | null>(PLACSP_CACHE_KEY, null);
    if (cached?.tenders?.length) {
      setPlacsp((prev) => mergeTenders(prev, cached.tenders));
      setPlacspInfo((prev) => prev ?? cached);
    }
  }, []);

  // Awards.
  useEffect(() => {
    fetch('/api/awards')
      .then((r) => r.json())
      .then((d: { mode: string; awards: Award[] }) => {
        setAwards(d.awards ?? []);
        setAwardsMode(d.mode === 'live' ? 'live' : 'sample');
      })
      .catch(() => setAwardsMode('error'));
  }, []);

  const syncPlacsp = useCallback(async () => {
    setPlacspSyncing(true);
    setPlacspSyncMsg('');
    try {
      const res = await fetch('/api/placsp-sync');
      const data = (await res.json()) as PlacspSeed;
      const merged = mergeTenders(placsp, data.tenders ?? []);
      setPlacsp(merged);
      setPlacspInfo(data);
      localStorage.setItem(PLACSP_CACHE_KEY, JSON.stringify(data));
      setPlacspSyncMsg(
        `Sincronizadas ${data.tenders?.length ?? 0} licitaciones de PLACSP (páginas: ${data.pagesFetched}). Cobertura parcial — no es el total.`,
      );
    } catch (e) {
      setPlacspSyncMsg(`No se pudo sincronizar PLACSP ahora: ${e instanceof Error ? e.message : 'error de red'}. Se mantienen los datos anteriores.`);
    } finally {
      setPlacspSyncing(false);
    }
  }, [placsp]);

  const allTenders = useMemo(() => mergeTenders(tenders, placsp), [tenders, placsp]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = allTenders.filter((t) => {
      if (q) {
        const hay = `${t.title} ${t.buyer} ${t.city ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (sector && !t.cpv.some((c) => c.startsWith(sector))) return false;
      if (region && t.region !== region) return false;
      // Null value = "sin importe publicado": never silently excluded by
      // the value filter. A min/max value only excludes tenders whose
      // published value is outside the range.
      if (minValue !== '' && t.valueEur != null && t.valueEur < Number(minValue)) return false;
      if (maxValue !== '' && t.valueEur != null && t.valueEur > Number(maxValue)) return false;
      if (deadlineDays !== '') {
        const d = daysToDeadline(t.deadline);
        if (d == null || d < 0 || d > Number(deadlineDays)) return false;
      }
      return true;
    });
    if (sort === 'deadline') {
      // Past deadlines sort last: the PLACSP feed stopped on 30/11/2026,
      // so some of its PUB entries are already closed.
      list = [...list].sort((a, b) => {
        const da = daysToDeadline(a.deadline);
        const db = daysToDeadline(b.deadline);
        const ka = !a.deadline || (da != null && da < 0) ? '9999-12-31' : a.deadline;
        const kb = !b.deadline || (db != null && db < 0) ? '9999-12-31' : b.deadline;
        return ka.localeCompare(kb);
      });
    } else if (sort === 'value-desc') {
      list = [...list].sort((a, b) => (b.valueEur ?? -1) - (a.valueEur ?? -1));
    } else if (sort === 'value-asc') {
      list = [...list].sort((a, b) => (a.valueEur ?? Number.MAX_SAFE_INTEGER) - (b.valueEur ?? Number.MAX_SAFE_INTEGER));
    }
    return list;
  }, [allTenders, query, sector, region, minValue, maxValue, deadlineDays, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const favoriteTenders = allTenders.filter((t) => favorites.includes(t.id));

  useEffect(() => { setPage(1); }, [query, sector, region, minValue, maxValue, deadlineDays, sort]);

  const toggleFavorite = (id: string) =>
    setFavorites((prev) => (prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]));

  const toggleChecklistItem = (tenderId: string, item: string) =>
    setChecklist((prev) => {
      const cur = prev[tenderId] ?? [];
      const next = cur.includes(item) ? cur.filter((i) => i !== item) : [...cur, item];
      return { ...prev, [tenderId]: next };
    });

  const saveSearch = () => {
    const name = savedName.trim();
    if (!name) return;
    const s: SavedSearch = {
      id: `${Date.now()}`,
      name,
      query, sector, region, minValue, maxValue, deadlineDays, sort,
      createdAt: new Date().toISOString(),
    };
    setSavedSearches((prev) => [s, ...prev]);
    setSavedName('');
  };

  const applySearch = (s: SavedSearch) => {
    setQuery(s.query); setSector(s.sector); setRegion(s.region);
    setMinValue(s.minValue); setMaxValue(s.maxValue);
    setDeadlineDays(s.deadlineDays); setSort(s.sort);
    setTab('radar');
  };

  const placspCities = useMemo(() => new Set(placsp.map((t) => t.city).filter(Boolean)).size, [placsp]);

  return (
    <div>
      <header className="header">
        <div className="container" style={{ paddingBottom: 0 }}>
          <h1>Radar de Licitaciones — Área de miembros</h1>
          <p>Licitaciones públicas de España para tu empresa: TED en vivo y PLACSP, con importe, organismo, plazo y enlace al aviso oficial.</p>
        </div>
      </header>

      <main className="container">
        <nav className="tabs" aria-label="Secciones">
          <button className={`tab ${tab === 'radar' ? 'active' : ''}`} onClick={() => setTab('radar')}>Radar</button>
          <button className={`tab ${tab === 'favoritos' ? 'active' : ''}`} onClick={() => setTab('favoritos')}>Favoritos ({favorites.length})</button>
          <button className={`tab ${tab === 'ganadores' ? 'active' : ''}`} onClick={() => setTab('ganadores')}>Quién ganó antes</button>
          <button className={`tab ${tab === 'empresa' ? 'active' : ''}`} onClick={() => setTab('empresa')}>Mi empresa</button>
        </nav>

        {mode === 'sample' && (
          <div className="banner banner-sample" role="alert">
            <strong>Modo muestra — datos reales de TED del 04/12/2026, no en vivo.</strong>
            {' '}El TED en vivo no está disponible ahora{modeError ? ` (${modeError})` : ''}. Estás viendo 60 licitaciones reales de España publicadas el 04/12/2026. Los importes no publicados en la muestra se muestran como «Importe en el pliego oficial».
          </div>
        )}
        {mode === 'live' && (
          <div className="banner banner-live">
            <span className="badge badge-live">En vivo · TED</span>
            Licitaciones de España directamente del TED (Tenders Electronic Daily).
          </div>
        )}
        {mode === 'loading' && <p className="muted">Cargando licitaciones del TED…</p>}
        {mode === 'error' && (
          <div className="banner banner-sample" role="alert">
            <strong>No se pudo cargar el TED ni la muestra.</strong> {modeError} Inténtalo de nuevo más tarde.
          </div>
        )}

        {tab === 'radar' && (
          <section>
            <div className="card">
              <div className="grid-filters">
                <div>
                  <label htmlFor="q">Buscar (título, organismo o ciudad)</label>
                  <input id="q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ej.: limpieza, Madrid, CSIC…" />
                </div>
                <div>
                  <label htmlFor="sector">Sector (CPV)</label>
                  <select id="sector" value={sector} onChange={(e) => setSector(e.target.value)}>
                    <option value="">Todos los sectores</option>
                    {CPV_SECTORS.map((s) => (
                      <option key={s.prefix} value={s.prefix}>{s.prefix} — {s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="region">Región</label>
                  <select id="region" value={region} onChange={(e) => setRegion(e.target.value)}>
                    <option value="">Toda España</option>
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                  <span className="muted">El filtro es por región, no por ciudad. La ciudad se busca con el texto de arriba.</span>
                </div>
                <div>
                  <label htmlFor="min">Importe mínimo (€)</label>
                  <input id="min" type="number" min="0" value={minValue} onChange={(e) => setMinValue(e.target.value)} placeholder="Sin mínimo" />
                </div>
                <div>
                  <label htmlFor="max">Importe máximo (€)</label>
                  <input id="max" type="number" min="0" value={maxValue} onChange={(e) => setMaxValue(e.target.value)} placeholder="Sin máximo" />
                </div>
                <div>
                  <label htmlFor="dl">Plazo</label>
                  <select id="dl" value={deadlineDays} onChange={(e) => setDeadlineDays(e.target.value)}>
                    <option value="">Cualquier plazo</option>
                    <option value="7">Cierra en 7 días</option>
                    <option value="15">Cierra en 15 días</option>
                    <option value="30">Cierra en 30 días</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="sort">Ordenar por</label>
                  <select id="sort" value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="deadline">Plazo (antes primero)</option>
                    <option value="value-desc">Importe (mayor primero)</option>
                    <option value="value-asc">Importe (menor primero)</option>
                  </select>
                </div>
              </div>
              <p className="muted">
                {filtered.length} licitaciones · TED: {tenders.length} · PLACSP sincronizadas: {placsp.length}
                {profile.sector ? ` · Tu sector (${sectorLabel(profile.sector)}) resaltado en las fichas que coinciden.` : ''}
                {' '}Las licitaciones sin importe publicado no se excluyen al filtrar por importe: se muestran como «sin importe publicado».
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  value={savedName}
                  onChange={(e) => setSavedName(e.target.value)}
                  placeholder="Nombre para guardar esta búsqueda"
                  style={{ maxWidth: 320 }}
                  aria-label="Nombre de la búsqueda guardada"
                />
                <button className="btn btn-secondary" onClick={saveSearch} disabled={!savedName.trim()}>Guardar búsqueda</button>
              </div>
              {savedSearches.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <strong>Búsquedas guardadas</strong>
                  <ul>
                    {savedSearches.map((s) => (
                      <li key={s.id}>
                        <button className="btn btn-small btn-secondary" onClick={() => applySearch(s)}>{s.name}</button>
                        {' '}
                        <button className="btn btn-small btn-danger" onClick={() => setSavedSearches((prev) => prev.filter((x) => x.id !== s.id))}>Eliminar</button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {pageItems.length === 0 && mode !== 'loading' && (
              <p className="muted">No hay licitaciones con estos filtros. Prueba a quitar el filtro de plazo o de importe — recuerda que muchas licitaciones no publican el importe en el aviso.</p>
            )}
            {pageItems.map((t) => (
              <TenderCard
                key={t.id}
                tender={t}
                isFavorite={favorites.includes(t.id)}
                onToggleFavorite={() => toggleFavorite(t.id)}
                profile={profile}
                checklistDone={checklist[t.id] ?? []}
                onToggleChecklist={(item) => toggleChecklistItem(t.id, item)}
                bidOpen={openBid === t.id}
                onToggleBid={() => setOpenBid(openBid === t.id ? null : t.id)}
                checklistOpen={openChecklist === t.id}
                onToggleChecklistPanel={() => setOpenChecklist(openChecklist === t.id ? null : t.id)}
              />
            ))}

            <div className="pagination">
              <button className="btn btn-secondary btn-small" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>← Anterior</button>
              <span>Página {safePage} de {totalPages}</span>
              <button className="btn btn-secondary btn-small" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>Siguiente →</button>
            </div>

            <CoveragePanel
              placspInfo={placspInfo}
              placspCount={placsp.length}
              placspCities={placspCities}
              syncing={placspSyncing}
              syncMsg={placspSyncMsg}
              onSync={syncPlacsp}
            />
          </section>
        )}

        {tab === 'favoritos' && (
          <section>
            <h2>Favoritos</h2>
            {favoriteTenders.length === 0 ? (
              <p className="muted">Aún no tienes favoritos. Marca la estrella en cualquier licitación del Radar para guardarla aquí.</p>
            ) : (
              favoriteTenders.map((t) => (
                <TenderCard
                  key={t.id}
                  tender={t}
                  isFavorite
                  onToggleFavorite={() => toggleFavorite(t.id)}
                  profile={profile}
                  checklistDone={checklist[t.id] ?? []}
                  onToggleChecklist={(item) => toggleChecklistItem(t.id, item)}
                  bidOpen={openBid === t.id}
                  onToggleBid={() => setOpenBid(openBid === t.id ? null : t.id)}
                  checklistOpen={openChecklist === t.id}
                  onToggleChecklistPanel={() => setOpenChecklist(openChecklist === t.id ? null : t.id)}
                />
              ))
            )}
          </section>
        )}

        {tab === 'ganadores' && (
          <section>
            <h2>Quién ganó antes</h2>
            {awardsMode === 'sample' && (
              <div className="banner banner-sample">
                <strong>Muestra verificada — 3 adjudicaciones reales del TED (02/11/2026).</strong>
                {' '}El historial en vivo del TED no está disponible ahora. Solo se muestran ganadores y valores publicados en el aviso oficial del TED.
              </div>
            )}
            {awardsMode === 'live' && (
              <div className="banner banner-live"><span className="badge badge-live">En vivo · TED</span> Adjudicaciones publicadas en el TED.</div>
            )}
            {awardsMode === 'loading' && <p className="muted">Cargando adjudicaciones…</p>}
            {awards.map((a) => (
              <article className="card" key={a.id}>
                <h3 style={{ margin: '0 0 6px' }}>{a.title}</h3>
                <p className="meta">{a.buyer}{a.publicationDate ? ` · Publicado: ${formatDateEs(a.publicationDate)}` : ''}</p>
                <p><strong>Ganador:</strong> {a.winner}</p>
                <p><strong>Importe adjudicado:</strong> {a.valueEur != null ? formatEur(a.valueEur) : 'No publicado en el aviso'}</p>
                <a href={a.url} target="_blank" rel="noreferrer">Ver aviso oficial en el TED ↗</a>
              </article>
            ))}
            {awards.length === 0 && awardsMode !== 'loading' && (
              <p className="muted">No hay adjudicaciones para mostrar ahora.</p>
            )}
          </section>
        )}

        {tab === 'empresa' && (
          <section>
            <h2>Mi empresa</h2>
            <div className="card">
              <p className="muted">Tu sector y tu región se usan para resaltar las licitaciones que coinciden contigo y para el resumen bid/no-bid. Se guardan solo en este navegador.</p>
              <div className="grid-filters">
                <div>
                  <label htmlFor="pname">Nombre de la empresa</label>
                  <input id="pname" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="pnif">NIF</label>
                  <input id="pnif" value={profile.nif} onChange={(e) => setProfile({ ...profile, nif: e.target.value })} placeholder="Ej.: B12345678" />
                </div>
                <div>
                  <label htmlFor="psector">Sector (CPV)</label>
                  <select id="psector" value={profile.sector} onChange={(e) => setProfile({ ...profile, sector: e.target.value })}>
                    <option value="">Sin sector definido</option>
                    {CPV_SECTORS.map((s) => (
                      <option key={s.prefix} value={s.prefix}>{s.prefix} — {s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="pregion">Región</label>
                  <select id="pregion" value={profile.region} onChange={(e) => setProfile({ ...profile, region: e.target.value })}>
                    <option value="">Sin región definida</option>
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="muted">Guardado automáticamente en este navegador.</p>
            </div>
            <div className="banner banner-note">
              MVP sin registro: tus favoritos, búsquedas y checklist se guardan en este navegador (localStorage). Si cambias de navegador o borras los datos, se pierden.
            </div>
          </section>
        )}

        <section className="pro" aria-label="Plan Pro">
          <h2>Plan Pro — 49 €/mes</h2>
          <p>Todo lo del Radar, más:</p>
          <ul>
            <li>Radar TED + PLACSP</li>
            <li>Resumen bid/no-bid por licitación</li>
            <li>Historial de adjudicaciones (quién ganó antes y por cuánto)</li>
            <li>Checklist de documentos por licitación</li>
            <li>Recordatorios de plazo</li>
          </ul>
          <p><strong>Garantía de 14 días:</strong> si no es para ti, te devolvemos el primer mes.</p>
          <p className="muted" style={{ color: '#cbd5e1' }}>
            Este MVP aún no tiene pago ni registro: no hay checkout real. Cuando esté disponible, podrás contratar el Pro desde aquí.
          </p>
        </section>

        <footer className="footer">
          <p>Fuentes oficiales: <a href="https://ted.europa.eu/" target="_blank" rel="noreferrer">TED (Tenders Electronic Daily)</a> y <a href="https://contrataciondelestado.es/" target="_blank" rel="noreferrer">PLACSP</a>. Cada ficha enlaza al aviso o expediente oficial. Lee siempre los pliegos oficiales antes de decidir.</p>
          <p>MVP sin registro: tus favoritos, búsquedas y checklist se guardan en este navegador (localStorage).</p>
        </footer>
      </main>
    </div>
  );
}

function mergeTenders(a: Tender[], b: Tender[]): Tender[] {
  const seen = new Set(a.map((t) => t.id));
  const out = [...a];
  for (const t of b) {
    const key = `${t.title}|${t.buyer}`;
    if (seen.has(t.id) || out.some((x) => `${x.title}|${x.buyer}` === key)) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out;
}

function CoveragePanel(props: {
  placspInfo: PlacspSeed | null;
  placspCount: number;
  placspCities: number;
  syncing: boolean;
  syncMsg: string;
  onSync: () => void;
}) {
  const { placspInfo, placspCount, placspCities, syncing, syncMsg, onSync } = props;
  return (
    <section className="card" aria-label="Cobertura PLACSP">
      <h2 style={{ marginTop: 0 }}>Cobertura PLACSP</h2>
      <p><strong>Licitaciones PLACSP sincronizadas:</strong> {placspCount}</p>
      <p><strong>Ciudades cubiertas:</strong> {placspCities > 0 ? placspCities : 'Sin datos (la ciudad no siempre viene en el feed)'}</p>
      <p><strong>Fecha del feed PLACSP:</strong> {placspInfo?.feedUpdated ?? 'Sin datos — la fecha propia del feed se detuvo el 30/11/2026'}</p>
      <p><strong>Última sincronización (seed):</strong> {placspInfo?.generatedAt ? new Date(placspInfo.generatedAt).toLocaleString('es-ES') : 'Sin datos'}</p>
      {placspInfo?.note && <p className="muted">{placspInfo.note}</p>}
      <p className="muted">
        Cobertura parcial: el feed PLACSP es una cadena cronológica pesada y no se puede descargar entera en una sola llamada sin servidor.
        No afirmamos aquí el total de licitaciones abiertas ni cobertura en tiempo real.
        La sincronización automática en Vercel Hobby es como máximo una vez al día (06:00), por lo que la sincronización cada 15 minutos de la versión anterior no es posible en este plan.
      </p>
      <button className="btn" onClick={onSync} disabled={syncing}>
        {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
      </button>
      {syncMsg && <p className="muted" role="status">{syncMsg}</p>}
    </section>
  );
}

function TenderCard(props: {
  tender: Tender;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  profile: CompanyProfile;
  checklistDone: string[];
  onToggleChecklist: (item: string) => void;
  bidOpen: boolean;
  onToggleBid: () => void;
  checklistOpen: boolean;
  onToggleChecklistPanel: () => void;
}) {
  const { tender: t, isFavorite, onToggleFavorite, profile, checklistDone, onToggleChecklist, bidOpen, onToggleBid, checklistOpen, onToggleChecklistPanel } = props;
  const days = daysToDeadline(t.deadline);
  const deadlineClass = days == null ? '' : days <= 7 ? 'deadline-red' : days <= 15 ? 'deadline-amber' : 'deadline-green';
  const matchesSector = !!profile.sector && t.cpv.some((c) => c.startsWith(profile.sector));
  const assessment = bidOpen ? assessBid(t, profile.name || profile.sector || profile.region ? profile : null) : null;
  const progress = Math.round((checklistDone.length / CHECKLIST_ITEMS.length) * 100);

  return (
    <article className="card">
      <div>
        <span className={`badge ${t.source === 'TED' ? 'badge-ted' : 'badge-placsp'}`}>{t.source}</span>
        {matchesSector && <span className="badge badge-ok">Coincide con tu sector</span>}
        {days != null && days <= 7 && days >= 0 && <span className="badge badge-urgent">Cierra en {days} días</span>}
        {days != null && days < 0 && <span className="badge badge-urgent">Plazo cerrado</span>}
      </div>
      <h3 style={{ margin: '8px 0 4px' }}>{t.title}</h3>
      <p className="meta">{t.buyer}</p>
      <p className="meta">
        {t.city ? `${t.city} · ` : ''}{t.region ?? 'Sin datos'}
        {' · '}CPV: {t.cpv.length ? t.cpv.join(', ') : 'Sin datos'}
        {t.publicationDate ? ` · Publicado: ${formatDateEs(t.publicationDate)}` : ''}
      </p>
      <p><strong>{formatEur(t.valueEur)}</strong>{t.valueEur == null && <span className="muted"> (sin importe publicado)</span>}</p>
      <p>
        <span className={deadlineClass}>
          {t.deadline ? `Plazo: ${formatDateEs(t.deadline)}${days != null ? ` (${days >= 0 ? `quedan ${days} días` : `cerrado hace ${Math.abs(days)} días`})` : ''}` : 'Plazo: sin fecha publicada — revisa el pliego oficial'}
        </span>
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <a href={t.url} target="_blank" rel="noreferrer">Ver aviso oficial ↗</a>
        <button className="btn btn-small btn-secondary" onClick={onToggleFavorite} aria-pressed={isFavorite}>
          {isFavorite ? '★ Quitar de favoritos' : '☆ Guardar en favoritos'}
        </button>
        <button className="btn btn-small btn-secondary" onClick={onToggleBid}>
          {bidOpen ? 'Ocultar bid/no-bid' : 'Ver bid/no-bid'}
        </button>
        <button className="btn btn-small btn-secondary" onClick={onToggleChecklistPanel}>
          Checklist ({checklistDone.length}/{CHECKLIST_ITEMS.length})
        </button>
      </div>

      {bidOpen && assessment && (
        <div style={{ marginTop: 12, borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
          <p><strong>Bid/no-bid: {assessment.verdict} — {assessment.score}/100</strong></p>
          <ul>
            {assessment.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <p className="muted">Lee siempre los pliegos oficiales antes de decidir.</p>
        </div>
      )}

      {checklistOpen && (
        <div className="checklist" style={{ marginTop: 12, borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
          <p><strong>Checklist de documentos — {progress}%</strong></p>
          <div className="progress"><div style={{ width: `${progress}%` }} /></div>
          {CHECKLIST_ITEMS.map((item) => (
            <label key={item}>
              <input type="checkbox" checked={checklistDone.includes(item)} onChange={() => onToggleChecklist(item)} />
              {item}
            </label>
          ))}
        </div>
      )}
    </article>
  );
}
