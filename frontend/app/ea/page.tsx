'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { get } from '@/lib/api';

interface EA {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  currency: string;
  ea_score: number;
  risk_grade: string;
  is_featured: boolean;
  tags: string[];
  version: string;
}

const GRADE_COLORS: Record<string, string> = {
  A: 'bg-green-100 text-green-800',
  B: 'bg-blue-100 text-blue-800',
  C: 'bg-yellow-100 text-yellow-800',
  D: 'bg-red-100 text-red-800',
};

export const metadata = {
  title: 'Katalog EA - EA SaaS',
};

export default function EaCatalogPage() {
  const [eas, setEas] = useState<EA[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    // Fetch EAs from API - endpoint belum ada, gunakan mock sementara
    const fetchEas = async () => {
      setLoading(true);
      try {
        // TODO: API endpoint /api/eas belum ada, gunakan data statis
        // const data = await get<{ eas: EA[] }>('/api/eas');
        // setEas(data.eas);
        
        // Mock data sementara
        setEas([
          { id: '1', name: 'Golden Scalper EA', slug: 'golden-scalper-ea', description: 'Scalping EA profesional untuk XAUUSD...', price: 99, currency: 'USD', ea_score: 88, risk_grade: 'A', is_featured: true, tags: ['scalping'], version: '1.2.0' },
          { id: '2', name: 'Trend Master Pro', slug: 'trend-master-pro', description: 'Trend following EA...', price: 149, currency: 'USD', ea_score: 72, risk_grade: 'B', is_featured: true, tags: ['trend_following'], version: '2.0.0' },
          { id: '3', name: 'Grid Recovery System', slug: 'grid-recovery-system', description: 'Grid trading system...', price: 199, currency: 'USD', ea_score: 45, risk_grade: 'C', is_featured: false, tags: ['grid'], version: '3.0.0' },
          { id: '4', name: 'Martingale Pro EA', slug: 'martingale-pro-ea', description: 'Martingale system...', price: 249, currency: 'USD', ea_score: 38, risk_grade: 'D', is_featured: false, tags: ['martingale'], version: '1.5.0' },
        ]);
      } catch (err: any) {
        setError(err.message || 'Gagal memuat katalog EA');
      } finally {
        setLoading(false);
      }
    };

    fetchEas();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-background/95 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <Link href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight">
              <span className="text-primary">EA</span><span>SaaS</span>
            </Link>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-3xl font-bold mb-8">Katalog Expert Advisor</h1>
        
        {loading && (
          <div className="text-center py-12">
            <p>Memuat EA...</p>
          </div>
        )}

        {error && (
          <div className="rounded-md bg-red-100 p-4 text-red-700 mb-4">
            {error}
          </div>
        )}

        {!loading && !error && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {eas.map((ea) => (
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
                  <span className="font-bold">{ea.currency} {ea.price}</span>
                  <span className="text-xs text-muted-foreground">Versi {ea.version}</span>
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
        )}
      </div>
    </div>
  );
}