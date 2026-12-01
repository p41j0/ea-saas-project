import Link from 'next/link';

export const metadata = {
  title: 'EA SaaS Marketplace - Katalog EA & Ranking Global',
  description: 'Telusuri katalog Expert Advisor MetaTrader, lihat ranking global, dan analitik backtest terbaru.',
};

const EAS = [
  {
    id: '1',
    name: 'Golden Scalper EA',
    slug: 'golden-scalper-ea',
    description: 'Scalping EA profesional untuk XAUUSD pada timeframe M15 dengan sistem manajemen risiko canggih.',
    price: 99,
    currency: 'USD',
    ea_score: 88,
    risk_grade: 'A',
    tags: ['scalping'],
    is_featured: true,
  },
  {
    id: '2',
    name: 'Trend Master Pro',
    slug: 'trend-master-pro',
    description: 'Trend following EA dengan filter Moving Average internal untuk deteksi arah tren.',
    price: 149,
    currency: 'USD',
    ea_score: 72,
    risk_grade: 'B',
    tags: ['trend_following'],
    is_featured: true,
  },
  {
    id: '3',
    name: 'Grid Recovery System',
    slug: 'grid-recovery-system',
    description: 'Grid trading system dengan banyak posisi searah tanpa stop loss jelas.',
    price: 199,
    currency: 'USD',
    ea_score: 45,
    risk_grade: 'C',
    tags: ['grid'],
    is_featured: false,
  },
  {
    id: '4',
    name: 'Martingale Pro EA',
    slug: 'martingale-pro-ea',
    description: 'Martingale system dengan lipat ganda lot setelah loss dan parameter MaxOrders.',
    price: 249,
    currency: 'USD',
    ea_score: 38,
    risk_grade: 'D',
    tags: ['martingale'],
    is_featured: false,
  },
];

const GRADE_COLORS: Record<string, string> = {
  A: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border-green-200 dark:border-green-800',
  B: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800',
  C: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 border-yellow-200 dark:border-yellow-800',
  D: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 border-red-200 dark:border-red-800',
};

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-background/95 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <Link href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight">
              <span className="text-primary">EA</span><span>SaaS</span>
            </Link>
            <div className="flex items-center gap-4">
              <Link href="/dashboard" className="hidden sm:block px-4 py-2 text-sm font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition">
                Masuk
              </Link>
              <Link href="/daftar" className="px-4 py-2 text-sm font-medium rounded-md border border-input bg-background hover:bg-secondary hover:text-accent-foreground transition">
                Daftar
              </Link>
            </div>
          </div>
        </div>
      </nav>

      <header className="py-12 px-4">
        <div className="max-w-7xl mx-auto text-center">
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-6">
            Marketplace Expert Advisor{' '}
            <span className="text-primary">MetaTrader</span>
          </h1>
          <p className="text-lg text-muted-foreground mb-8 max-w-2xl mx-auto">
            Jual, beli, dan kelola EA trading dengan lisensi tervalidasi, analitik backtest interaktif,
            dan broker referral terpercaya.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <Link href="/katalog" className="px-6 py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary/90 transition w-full sm:w-auto">
              Jelajahi Katalog EA
            </Link>
            <Link href="/broker" className="px-6 py-3 border border-input bg-background text-muted-foreground font-medium rounded-lg hover:bg-secondary transition w-full sm:w-auto">
              Broker Referral
            </Link>
          </div>
        </div>
      </header>

      <section className="py-12 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
            <h2 className="text-2xl font-semibold">EA Populer</h2>
            <Link href="/katalog" className="text-sm text-primary hover:underline">
              Lihat semua →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {EAS.map((ea) => (
              <Link
                key={ea.id}
                href={`/ea/${ea.slug}`}
                className="group card bg-card border border-border rounded-xl p-6 hover:shadow-md transition-colors"
              >
                <div className="flex items-center justify-between mb-4">
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full ${GRADE_COLORS[ea.risk_grade] || GRADE_COLORS.D}`}>
                    Grade {ea.risk_grade}
                  </span>
                  <span className="text-xs font-semibold">{ea.ea_score}/100</span>
                </div>
                <h3 className="font-semibold text-lg mb-2 group-hover:text-primary transition">{ea.name}</h3>
                <p className="text-sm text-muted-foreground mb-4 line-clamp-2">{ea.description}</p>
                <div className="flex items-center justify-between mt-4 pt-4 border-t border-border">
                  <span className="font-bold">$ {ea.price}</span>
                  <span className="text-xs text-muted-foreground">{ea.currency}</span>
                </div>
                <div className="flex gap-2 mt-3">
                  {ea.tags.map((tag) => (
                    <span key={tag} className="px-2 py-1 text-xs bg-secondary rounded text-secondary-foreground">
                      {tag.replace('_', ' ')}
                    </span>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="py-12 px-4 bg-secondary">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-2xl font-semibold mb-8">Fitur Platform</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-card p-6 rounded-xl border border-border">
              <h3 className="font-semibold mb-2">Analitik Backtest</h3>
              <p className="text-sm text-muted-foreground">
                Equity curve, monthly heatmap, drawdown map, dan statistik trade lengkap.
              </p>
            </div>
            <div className="bg-card p-6 rounded-xl border border-border">
              <h3 className="font-semibold mb-2">Lisensi Tervalidasi</h3>
              <p className="text-sm text-muted-foreground">
                Account binding, rate limiting, dan audit log untuk keamanan lisensi EA.
              </p>
            </div>
            <div className="bg-card p-6 rounded-xl border border-border">
              <h3 className="font-semibold mb-2">Broker Referral</h3>
              <p className="text-sm text-muted-foreground">
                Daftar broker dengan referral link dan pelacakan klik efektivitas.
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-border py-8 px-4 bg-background">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-muted-foreground">
          <span>EA SaaS Marketplace &copy; {new Date().getFullYear()}</span>
          <div className="flex gap-4">
            <Link href="/privasi" className="hover:text-foreground transition">
              Privasi
            </Link>
            <Link href="/syarat" className="hover:text-foreground transition">
              Syarat Layanan
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}