import { daysToDeadline } from './constants';
import type { CompanyProfile, Tender } from './types';

export interface BidAssessment {
  score: number;
  verdict: 'Conviene' | 'A valorar' | 'No conviene ahora';
  reasons: string[];
}

// Deterministic summary computed ONLY from real notice fields:
// days to deadline, value present/absent, CPV match with the profile
// sector, region match. No invented data.
export function assessBid(tender: Tender, profile: CompanyProfile | null): BidAssessment {
  let score = 50;
  const reasons: string[] = [];

  const days = daysToDeadline(tender.deadline);
  if (days == null) {
    reasons.push('Sin fecha límite publicada: revisa el pliego oficial para confirmar el plazo.');
  } else if (days < 0) {
    score -= 30;
    reasons.push(`Plazo cerrado hace ${Math.abs(days)} días.`);
  } else if (days <= 7) {
    score -= 10;
    reasons.push(`Quedan ${days} días: poco margen para preparar la oferta.`);
  } else if (days <= 15) {
    reasons.push(`Quedan ${days} días: margen justo, empieza ya.`);
  } else {
    score += 10;
    reasons.push(`Quedan ${days} días: hay margen para preparar la oferta.`);
  }

  if (tender.valueEur == null) {
    reasons.push('Importe no publicado en el aviso: consulta el pliego oficial antes de valorar.');
  } else {
    score += 5;
    reasons.push(`Importe publicado: ${new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(tender.valueEur)}.`);
  }

  if (profile?.sector && tender.cpv.some((c) => c.startsWith(profile.sector))) {
    score += 20;
    reasons.push('El CPV coincide con el sector de tu empresa.');
  } else if (profile?.sector) {
    score -= 10;
    reasons.push('El CPV no coincide con el sector de tu empresa.');
  }

  if (profile?.region && tender.region === profile.region) {
    score += 10;
    reasons.push(`La licitación es de tu región (${profile.region}).`);
  } else if (profile?.region && tender.region && tender.region !== 'Sin datos') {
    reasons.push(`La licitación es de ${tender.region}, no de tu región (${profile.region}).`);
  }

  score = Math.max(0, Math.min(100, score));
  const verdict: BidAssessment['verdict'] =
    score >= 70 ? 'Conviene' : score >= 45 ? 'A valorar' : 'No conviene ahora';
  return { score, verdict, reasons };
}
