import type { Metadata } from 'next';

// Halaman /ea/[id] berupa Client Component (charts recharts), jadi metadata
// halaman tidak boleh ada di page.tsx — ia didefinisikan di layout segmen ini.
export const metadata: Metadata = {
  title: 'Detail EA - EA SaaS Marketplace',
  description: 'Lihat analitik backtest lengkap, statistik trading, dan detail lisensi EA.',
};

export default function EADetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
