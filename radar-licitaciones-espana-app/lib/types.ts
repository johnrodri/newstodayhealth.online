export type Source = 'TED' | 'PLACSP';

export interface Tender {
  id: string;
  source: Source;
  title: string;
  buyer: string;
  city: string | null;
  region: string | null;
  valueEur: number | null;
  deadline: string | null; // ISO date YYYY-MM-DD or full ISO
  publicationDate?: string | null;
  cpv: string[];
  url: string;
}

export interface Award {
  id: string;
  title: string;
  buyer: string;
  winner: string;
  valueEur: number | null;
  publicationDate: string | null;
  url: string;
}

export interface CompanyProfile {
  name: string;
  nif: string;
  sector: string; // CPV prefix, e.g. "45"
  region: string;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  sector: string;
  region: string;
  minValue: string;
  maxValue: string;
  deadlineDays: string;
  sort: string;
  createdAt: string;
}

export interface PlacspSeed {
  generatedAt: string;
  feedUpdated: string | null;
  pagesFetched: number;
  tenders: Tender[];
  note: string;
}

export const SAMPLE_DATE = '04/12/2026';

export const FAVORITES_KEY = 'radar_favorites_v1';
export const SAVED_SEARCHES_KEY = 'radar_saved_searches_v1';
export const PROFILE_KEY = 'radar_profile_v1';
export const CHECKLIST_KEY = 'radar_checklist_v1';
export const PLACSP_CACHE_KEY = 'placsp_cache_v1';
