export const REGIONS = [
  'Galicia',
  'Asturias',
  'Cantabria',
  'País Vasco',
  'Navarra',
  'La Rioja',
  'Aragón',
  'Comunidad de Madrid',
  'Castilla y León',
  'Castilla-La Mancha',
  'Extremadura',
  'Cataluña',
  'Comunitat Valenciana',
  'Illes Balears',
  'Andalucía',
  'Región de Murcia',
  'Ceuta',
  'Melilla',
  'Canarias',
] as const;

// CPV two-digit prefixes with a Spanish label. Derived from the real
// 60-tender TED sample plus the common prefixes named in the spec.
export const CPV_SECTORS: { prefix: string; label: string }[] = [
  { prefix: '03', label: 'Agricultura y productos alimenticios' },
  { prefix: '09', label: 'Energía y electricidad' },
  { prefix: '14', label: 'Minería y canteras' },
  { prefix: '15', label: 'Alimentos y bebidas' },
  { prefix: '16', label: 'Maquinaria agrícola' },
  { prefix: '18', label: 'Ropa y guantes de trabajo' },
  { prefix: '19', label: 'Cuero y calzado' },
  { prefix: '22', label: 'Imprenta y publicaciones' },
  { prefix: '24', label: 'Productos químicos' },
  { prefix: '30', label: 'Material de oficina e informática' },
  { prefix: '31', label: 'Máquinas y aparatos eléctricos' },
  { prefix: '32', label: 'Equipos de telecomunicaciones' },
  { prefix: '33', label: 'Material médico y de laboratorio' },
  { prefix: '34', label: 'Vehículos y equipos de transporte' },
  { prefix: '35', label: 'Equipo de seguridad y emergencia' },
  { prefix: '37', label: 'Juegos, juguetes y deporte' },
  { prefix: '38', label: 'Equipo de laboratorio y óptico' },
  { prefix: '39', label: 'Mobiliario y equipamiento' },
  { prefix: '42', label: 'Climatización y maquinaria industrial' },
  { prefix: '43', label: 'Maquinaria industrial' },
  { prefix: '44', label: 'Materiales de construcción' },
  { prefix: '45', label: 'Construcción y obras' },
  { prefix: '48', label: 'Software y sistemas de información' },
  { prefix: '50', label: 'Vehículos y mantenimiento' },
  { prefix: '55', label: 'Catering y hostelería' },
  { prefix: '60', label: 'Transporte y taxis' },
  { prefix: '63', label: 'Servicios de apoyo al transporte' },
  { prefix: '64', label: 'Servicios postales y telecomunicaciones' },
  { prefix: '66', label: 'Seguros' },
  { prefix: '70', label: 'Servicios inmobiliarios' },
  { prefix: '71', label: 'Arquitectura e ingeniería' },
  { prefix: '72', label: 'Servicios informáticos y consultoría TI' },
  { prefix: '73', label: 'Investigación y desarrollo' },
  { prefix: '75', label: 'Servicios de administración pública' },
  { prefix: '76', label: 'Servicios relacionados con la industria' },
  { prefix: '77', label: 'Servicios agrícolas y forestales' },
  { prefix: '79', label: 'Servicios empresariales y de consultoría' },
  { prefix: '80', label: 'Educación y formación' },
  { prefix: '85', label: 'Servicios de salud' },
  { prefix: '90', label: 'Limpieza y gestión de residuos' },
  { prefix: '92', label: 'Servicios recreativos y deportivos' },
  { prefix: '98', label: 'Otros servicios' },
];

export function sectorLabel(prefix: string): string {
  return CPV_SECTORS.find((s) => s.prefix === prefix)?.label ?? `CPV ${prefix}`;
}

export function formatEur(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return 'Importe en el pliego oficial';
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function daysToDeadline(deadline: string | null | undefined): number | null {
  if (!deadline) return null;
  const d = new Date(deadline);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((target.getTime() - startOfToday.getTime()) / 86400000);
}

export function formatDateEs(iso: string | null | undefined): string {
  if (!iso) return 'Sin fecha publicada';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
