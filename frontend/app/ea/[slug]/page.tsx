'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { get, post } from '@/lib/api';
import type { EA } from '@/lib/types';

const GRADE_COLORS: Record<string, string> = {
  A: 'bg-green-100 text-green-800',
  B: 'bg-blue-100 text-blue-800',
  C: 'bg-yellow-100 text-yellow-800',
  D: 'bg-red-100 text-red-800',
};

async function fetchEaBySlug(slug: string): Promise<EA | null> {
  const data = await get<{ ea: EA }>(`/api/eas/${slug}`);
  return data.ea;
}

export default function EaDetailPage({ params }: { params: { slug: string } }) {
  const router = useRouter();
  const [ea, setEa] = useState<EA | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [buying, setBuying] = useState(false);
  const [buyError, setBuyError] = useState('');

  const handleCheckout = async () => {
    if (!ea || buying) return;
    setBuying(true);
    setBuyError('');
    try {
      const res = await post<{
        payment_id: string;
        invoice_number: string;
        provider_payment_id: string;
        checkout_url: string;
        status: string;
      }>('/api/payments/checkout', {
        ea_id: ea.id,
        plan: 'lifetime',
        currency: ea.currency,
        provider: 'stripe',
      });
      // Backend mengembalikan checkout_url; arahkan pengguna ke sana.
      window.location.href = res.checkout_url;
    } catch (err: any) {
      if (err.message?.includes('401')) {
        router.push('/login?next=' + encodeURIComponent(`/ea/${ea.slug}`));
      } else {
        setBuyError(err.message || 'Gagal membuat checkout');
      }
    } finally {
      setBuying(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const loadEa = async () => {
      setLoading(true);
      try {
        const data = await fetchEaBySlug(params.slug);
        if (cancelled) return;
        setEa(data);
      } catch (err: any) {
        if (cancelled) return;
        // Endpoint mengembalikan 404 bila EA tidak ditemukan.
        if (err.message?.includes('404')) {
          setError('EA tidak ditemukan');
        } else {
          setError(err.message || 'Gagal memuat data EA');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadEa();
    return () => {
      cancelled = true;
    };
  }, [params.slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p>Memuat EA...</p>
      </div>
    );
  }

  if (error || !ea) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center flex-col">
        <p className="text-red-600 mb-4">{error || 'EA tidak ditemukan'}</p>
        <Link href="/ea" className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90">
          Kembali ke Katalog
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-background/95 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <Link href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight">
              <span className="text-primary">EA</span><span>SaaS</span>
            </Link>
            <Link href="/dashboard" className="px-4 py-2 text-sm font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition">
              Dashboard
            </Link>
          </div>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-card rounded-xl border border-border p-6 mb-6">
          <div className="flex items-start justify-between">
            <div>
              <span className={`text-xs font-semibold px-2 py-1 rounded-full ${GRADE_COLORS[ea.risk_grade]} mb-2 inline-block`}>
                Grade {ea.risk_grade}
              </span>
              <h1 className="text-2xl font-bold mb-2">{ea.name}</h1>
              <p className="text-muted-foreground">{ea.short_description}</p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold mb-1">{ea.currency} {ea.price}</div>
              <div className="text-sm text-muted-foreground">Skor: {ea.ea_score}/100</div>
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">Deskripsi</h2>
          <p className="text-muted-foreground leading-relaxed">{ea.description}</p>
        </div>

        <div className="bg-card rounded-xl border border-border p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">Fitur</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="font-medium mb-2">Versi</h3>
              <p className="text-muted-foreground">{ea.version}</p>
            </div>
            <div>
              <h3 className="font-medium mb-2">Tags</h3>
              <div className="flex flex-wrap gap-2">
                {ea.tags.map((tag) => (
                  <span key={tag} className="px-2 py-1 text-xs bg-secondary rounded text-secondary-foreground">
                    {tag.replace('_', ' ')}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-6">
          <h2 className="text-xl font-semibold mb-4">Backtest Analitik</h2>
          <p className="text-muted-foreground mb-4">
            Analisis backtest menunjukkan performa kuat pada timeframe yang disebutkan.
            Anda bisa mengunduh file report lengkap setelah membeli EA ini.
          </p>
          
          {buyError && (
            <p className="mb-4 text-sm text-red-600">{buyError}</p>
          )}
          <button
            onClick={handleCheckout}
            disabled={buying}
            className="w-full md:w-auto px-6 py-3 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {buying ? 'Memproses...' : `Beli untuk ${ea.currency} ${ea.price}`}
          </button>
        </div>
      </div>
    </div>
  );
}