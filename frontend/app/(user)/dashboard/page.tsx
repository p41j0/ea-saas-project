'use client';

import { useState, useEffect } from 'react';
import { DollarSign, Clock, CreditCard, ShieldCheck, LayoutGrid } from 'lucide-react';
import { get } from '@/lib/api';

interface UserDashboardProps {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

interface License {
  id: string;
  license_key: string;
  ea_name: string;
  max_accounts: number;
  expires_at: string | null;
  is_active: boolean;
  bound_accounts?: string[];
  version: string;
  created_at: string;
  ea_price: number;
}

interface Subscription {
  id: string;
  plan: string;
  status: string;
  starts_at: string;
  ends_at: string | null;
  auto_renew: boolean;
  amount: number;
  currency: string;
  provider: string;
  payment_status: string;
}

interface Payment {
  id: string;
  amount: number;
  currency: string;
  provider: string;
  status: string;
  invoice_number: string;
  created_at: string;
  paid_at: string | null;
}

export default function UserDashboard({ searchParams }: UserDashboardProps) {
  const [user, setUser] = useState<Profile | null>(null);
  const [licenses, setLicenses] = useState<License[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      document.title = 'Dashboard Pembeli - EA SaaS';
      try {
        const [{ user: profile }, { licenses: lisensi }, { subscriptions }, { payments }] =
          await Promise.all([
            get<{ user: Profile }>('/api/users/profile'),
            get<{ licenses: License[] }>('/api/users/licenses'),
            get<{ subscriptions: Subscription[] }>('/api/users/subscriptions'),
            get<{ payments: Payment[] }>('/api/payments'),
          ]);

        if (cancelled) return;
        setUser(profile);
        setLicenses(lisensi);
        setSubscriptions(subscriptions);
        setPayments(payments);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <div className="min-h-screen bg-background p-8">Memuat data...</div>;
  if (error) return <div className="min-h-screen bg-background p-8 text-red-600">{error}</div>;

  const statCards = [
    { title: 'Lisensi Aktif', value: licenses.filter(l => l.is_active).length, icon: <ShieldCheck className="w-5 h-5 text-green-600" />, color: 'bg-green-100 text-green-800' },
    { title: 'Total Dibayar', value: `$${payments.reduce((a, b) => a + b.amount, 0)}`, icon: <DollarSign className="w-5 h-5 text-blue-600" />, color: 'bg-blue-100 text-blue-800' },
    { title: 'Langganan Aktif', value: subscriptions.filter(s => s.status === 'active').length, icon: <CreditCard className="w-5 h-5 text-purple-600" />, color: 'bg-purple-100 text-purple-800' },
    { title: 'Akun Terbind', value: licenses.reduce((a, b) => a + (b.bound_accounts ?? []).length, 0), icon: <Clock className="w-5 h-5 text-orange-600" />, color: 'bg-orange-100 text-orange-800' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-background/95 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <a href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight">
              <span className="text-primary">EA</span><span>SaaS</span>
            </a>
            <div className="flex items-center gap-4">
              <span className="text-sm text-muted-foreground">{user?.full_name ?? 'Pengguna'}</span>
              <a href="/api/auth/logout" className="px-4 py-2 text-sm font-medium rounded-md border border-input bg-background hover:bg-secondary transition">
                Keluar
              </a>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Dashboard Pembeli</h1>
            <p className="text-muted-foreground">Kelola lisensi, langganan, dan pembayaran EA Anda.</p>
          </div>
          <a href="/ea/golden-scalper-ea" className="px-6 py-3 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition flex items-center gap-2">
            <LayoutGrid className="w-5 h-5" />
            Beli EA Baru
          </a>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {statCards.map((card) => (
            <div key={card.title} className="bg-card p-6 rounded-xl border border-border shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${card.color}`}>
                  {card.icon}
                </div>
                <span className="text-xs font-medium text-muted-foreground">{card.title}</span>
              </div>
              <div className="text-2xl font-bold">{card.value}</div>
            </div>
          ))}
        </div>

        {/* Licenses */}
        <div className="mb-8">
          <div className="flex justify-between items-end mb-4">
            <h2 className="text-lg font-semibold">Lisensi EA Anda</h2>
          </div>
          <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
            {licenses.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">Belum ada lisensi EA.</div>
            ) : (
              <table className="w-full text-left">
                <thead className="bg-secondary">
                  <tr>
                    <th className="px-4 py-3 text-sm font-medium">EA</th>
                    <th className="px-4 py-3 text-sm font-medium">License Key</th>
                    <th className="px-4 py-3 text-sm font-medium">Akun Terbind</th>
                    <th className="px-4 py-3 text-sm font-medium">Kadaluarsa</th>
                    <th className="px-4 py-3 text-sm font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {licenses.map((lic) => (
                    <tr key={lic.id} className="border-b border-border hover:bg-muted/50 transition">
                      <td className="px-4 py-3">{lic.ea_name}</td>
                      <td className="px-4 py-3 font-mono text-sm">{lic.license_key}</td>
                      <td className="px-4 py-3">{lic.bound_accounts?.join(', ') ?? '-'}</td>
                      <td className="px-4 py-3">{lic.expires_at ? new Date(lic.expires_at).toLocaleDateString('id-ID') : 'Lifetime'}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${lic.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                          {lic.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Subscriptions */}
        <div className="mb-8">
          <h2 className="text-lg font-semibold mb-4">Langganan</h2>
          {subscriptions.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">Belum ada langganan aktif.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {subscriptions.map((sub) => (
                <div key={sub.id} className="bg-card p-6 rounded-xl border border-border shadow-sm">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="font-bold">{sub.plan.charAt(0).toUpperCase() + sub.plan.slice(1)}</h3>
                      <p className="text-sm text-muted-foreground">{sub.status}</p>
                    </div>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${sub.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                      {sub.status}
                    </span>
                  </div>
                  <div className="space-y-2 text-sm">
                    <p><span className="font-medium">Dimulai:</span> {new Date(sub.starts_at).toLocaleDateString('id-ID')}</p>
                    <p><span className="font-medium">Kadaluarsa:</span> {sub.ends_at ? new Date(sub.ends_at).toLocaleDateString('id-ID') : 'Lifetime'}</p>
                    <p><span className="font-medium">Auto-renew:</span> {sub.auto_renew ? 'Ya' : 'Tidak'}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Payments */}
        <div>
          <h2 className="text-lg font-semibold mb-4">Pembayaran Terkini</h2>
          <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
            {payments.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">Belum ada riwayat pembayaran.</div>
            ) : (
              <table className="w-full text-left">
                <thead className="bg-secondary">
                  <tr>
                    <th className="px-4 py-3 text-sm font-medium">Tanggal</th>
                    <th className="px-4 py-3 text-sm font-medium">Jumlah</th>
                    <th className="px-4 py-3 text-sm font-medium">Provider</th>
                    <th className="px-4 py-3 text-sm font-medium">Invoice</th>
                    <th className="px-4 py-3 text-sm font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((pay) => (
                    <tr key={pay.id} className="border-b border-border hover:bg-muted/50 transition">
                      <td className="px-4 py-3">{new Date(pay.created_at).toLocaleDateString('id-ID')}</td>
                      <td className="px-4 py-3">${pay.amount} {pay.currency}</td>
                      <td className="px-4 py-3">{pay.provider}</td>
                      <td className="px-4 py-3 font-mono text-sm">{pay.invoice_number}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${pay.status === 'paid' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                          {pay.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
