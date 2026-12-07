import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Radar de Licitaciones — Área de miembros',
  description: 'Radar de licitaciones públicas de España (TED + PLACSP) para pequeñas empresas. Licitaciones en vivo, favoritos, bid/no-bid, checklist y quién ganó antes.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
