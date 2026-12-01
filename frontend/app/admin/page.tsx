import { DollarSign, Users, ShieldAlert, LayoutGrid, BarChart3, Settings } from 'lucide-react';

export const metadata = {
  title: 'Admin Panel - EA SaaS',
};

interface AdminDashboardProps {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

const STATS = [
  { title: 'Total Pengguna', value: '1,234', icon: <Users className="w-5 h-5 text-blue-600" />, color: 'bg-blue-100 text-blue-800' },
  { title: 'EA Tersedia', value: '45', icon: <LayoutGrid className="w-5 h-5 text-purple-600" />, color: 'bg-purple-100 text-purple-800' },
  { title: 'Lisensi Aktif', value: '890', icon: <ShieldAlert className="w-5 h-5 text-green-600" />, color: 'bg-green-100 text-green-800' },
  { title: 'Pendapatan', value: '$45,230', icon: <DollarSign className="w-5 h-5 text-orange-600" />, color: 'bg-orange-100 text-orange-800' },
];

const MOCK_USERS = [
  { id: 1, name: 'Admin Sistem', email: 'admin@easaas.local', role: 'super_admin', status: 'Aktif' },
  { id: 2, name: 'Contoh Pembeli', email: 'buyer@easaas.local', role: 'user', status: 'Aktif' },
];

const MOCK_EAS = [
  { id: 1, name: 'Golden Scalper EA', price: '$99', score: 88, grade: 'A', status: 'Aktif' },
  { id: 2, name: 'Trend Master Pro', price: '$149', score: 72, grade: 'B', status: 'Aktif' },
  { id: 3, name: 'Grid Recovery System', price: '$199', score: 45, grade: 'C', status: 'Aktif' },
];

export default function AdminDashboard({ searchParams }: AdminDashboardProps) {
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
                    {MOCK_USERS.map((u) => (
                      <tr key={u.id} className="border-b border-border hover:bg-muted/50 transition">
                        <td className="px-4 py-3">{u.name}</td>
                        <td className="px-4 py-3">{u.email}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${u.role === 'super_admin' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800`}>
                            {u.status}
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
              {MOCK_EAS.map((ea) => (
                <div key={ea.id} className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/50">
                  <div>
                    <div className="font-medium">{ea.name}</div>
                    <div className="text-xs text-muted-foreground">{ea.price}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${ea.grade === 'A' ? 'bg-green-100 text-green-800' : ea.grade === 'B' ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800'}`}>
                      {ea.grade}
                    </span>
                    <span className="text-xs font-medium">{ea.score}/100</span>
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