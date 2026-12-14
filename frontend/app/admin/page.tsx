'use client';

import { useEffect, useState } from 'react';
import { DollarSign, Users, ShieldAlert, LayoutGrid } from 'lucide-react';
import { get } from '@/lib/api';

interface DashboardStats {
  total_users: number;
  total_eas: number;
  active_licenses: number;
  total_revenue: number;
}

interface AdminUser {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
}

interface AdminEa {
  id: string;
  name: string;
  slug: string;
  price: number;
  currency: string;
  ea_score: number;
  risk_grade: string;
  is_active: boolean;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [eas, setEas] = useState<AdminEa[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [statsData, usersData, easData] = await Promise.all([
          get<DashboardStats>('/api/admin/dashboard'),
          get<{ users: AdminUser[] }>('/api/admin/users'),
          get<{ eas: AdminEa[] }>('/api/admin/eas'),
        ]);
        if (cancelled) return;
        setStats(statsData);
        setUsers(usersData.users);
        setEas(easData.eas);
      } catch (err: any) {
        if (cancelled) return;
        setError(err.message || 'Gagal memuat data admin');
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

  const STATS = [
    { title: 'Total Pengguna', value: String(stats?.total_users ?? 0), icon: <Users className="w-5 h-5 text-blue-600" />, color: 'bg-blue-100 text-blue-800' },
    { title: 'EA Tersedia', value: String(stats?.total_eas ?? 0), icon: <LayoutGrid className="w-5 h-5 text-purple-600" />, color: 'bg-purple-100 text-purple-800' },
    { title: 'Lisensi Aktif', value: String(stats?.active_licenses ?? 0), icon: <ShieldAlert className="w-5 h-5 text-green-600" />, color: 'bg-green-100 text-green-800' },
    { title: 'Pendapatan', value: `$${(stats?.total_revenue ?? 0).toLocaleString('id-ID')}`, icon: <DollarSign className="w-5 h-5 text-orange-600" />, color: 'bg-orange-100 text-orange-800' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-background/95 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <a href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight">
              <span className="text-primary">EA</span><span>SaaS</span> <span className="text-xs bg-secondary px-2 py-0.5 rounded text-secondary-foreground">Admin</span>
            </a>
            <div className="flex items-center gap-4">
              <span className="text-sm text-muted-foreground">Admin Sistem</span>
              <a href="/api/auth/logout" className="px-4 py-2 text-sm font-medium rounded-md border border-input bg-background hover:bg-secondary transition">
                Keluar
              </a>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold mb-8">Panel Administrasi</h1>

        {/* Stat Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {STATS.map((card) => (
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

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <h3 className="font-semibold mb-4">Manajemen EA</h3>
            <p className="text-sm text-muted-foreground mb-4">Upload EA, atur harga, dan kelola katalog.</p>
            <button className="w-full py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition">
              Kelola EA
            </button>
          </div>
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <h3 className="font-semibold mb-4">Manajemen Lisensi</h3>
            <p className="text-sm text-muted-foreground mb-4">Terbitkan, cabut, dan pantau lisensi EA.</p>
            <button className="w-full py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition">
              Kelola Lisensi
            </button>
          </div>
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <h3 className="font-semibold mb-4">Broker Referral</h3>
            <p className="text-sm text-muted-foreground mb-4">Kelola broker dan pelacakan klik referral.</p>
            <button className="w-full py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition">
              Kelola Broker
            </button>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
              <h3 className="font-semibold mb-4">Pengguna Terkini</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-secondary">
                    <tr>
                      <th className="px-4 py-3 text-sm font-medium">Nama</th>
                      <th className="px-4 py-3 text-sm font-medium">Email</th>
                      <th className="px-4 py-3 text-sm font-medium">Role</th>
                      <th className="px-4 py-3 text-sm font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} className="border-b border-border hover:bg-muted/50 transition">
                        <td className="px-4 py-3">{u.full_name || '-'}</td>
                        <td className="px-4 py-3">{u.email}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${u.role === 'super_admin' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${u.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                            {u.is_active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="bg-card p-6 rounded-xl border border-border shadow-sm h-fit">
            <h3 className="font-semibold mb-4">EA Terbaru</h3>
            <div className="space-y-4">
              {eas.map((ea) => (
                <div key={ea.id} className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/50">
                  <div>
                    <div className="font-medium">{ea.name}</div>
                    <div className="text-xs text-muted-foreground">{ea.currency} {ea.price}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${ea.risk_grade === 'A' ? 'bg-green-100 text-green-800' : ea.risk_grade === 'B' ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800'}`}>
                      {ea.risk_grade}
                    </span>
                    <span className="text-xs font-medium">{ea.ea_score}/100</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}