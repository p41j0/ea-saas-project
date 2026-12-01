"use client";

import { notFound } from 'next/navigation';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area, BarChart, Bar, Cell, PieChart, Pie, PieChart as PieChartComp,
} from 'recharts';
import { Activity, BarChart as BarChartIcon, TrendingUp, ShieldAlert, DollarSign, Clock } from 'lucide-react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'];

interface EADetailPageProps {
  params: { id: string };
}

// Mock data - dalam produksi data ini diambil dari API
const MOCK_EA = {
  id: 'ea-1',
  name: 'Golden Scalper EA',
  slug: 'golden-scalper-ea',
  description: 'Scalping EA profesional untuk XAUUSD M15',
  version: '1.2.0',
  price: 99,
  currency: 'USD',
  ea_score: 88,
  risk_grade: 'A',
  tags: ['scalping'],
  seller: { name: 'Trader Pro', email: 'seller@example.com' },
  statistics: {
    net_profit: 3250.50,
    profit_factor: 1.85,
    recovery_factor: 4.20,
    max_drawdown: 12.00,
    sharpe_ratio: 1.10,
    total_trades: 210,
    win_rate: 64.76,
    avg_profit: 38.50,
    avg_loss: -18.20,
    avg_position_duration_min: 280,
  },
  equity_curve: [
    { time: '2024-01-01', balance: 10000, equity: 10000 },
    { time: '2024-02-01', balance: 10500, equity: 10500 },
    { time: '2024-03-01', balance: 11200, equity: 11200 },
    { time: '2024-04-01', balance: 10800, equity: 10800 },
    { time: '2024-05-01', balance: 11500, equity: 11500 },
    { time: '2024-06-01', balance: 12200, equity: 12200 },
    { time: '2024-07-01', balance: 12800, equity: 12800 },
    { time: '2024-08-01', balance: 12400, equity: 12400 },
    { time: '2024-09-01', balance: 13100, equity: 13100 },
    { time: '2024-10-01', balance: 13400, equity: 13400 },
    { time: '2024-11-01', balance: 13000, equity: 13000 },
    { time: '2024-12-01', balance: 13250, equity: 13250 },
  ],
  monthly_heatmap: [
    { month: '2024-01', profit: 450 },
    { month: '2024-02', profit: 700 },
    { month: '2024-03', profit: 600 },
    { month: '2024-04', profit: -400 },
    { month: '2024-05', profit: 800 },
    { month: '2024-06', profit: 700 },
    { month: '2024-07', profit: 600 },
    { month: '2024-08', profit: -400 },
    { month: '2024-09', profit: 900 },
    { month: '2024-10', profit: 500 },
    { month: '2024-11', profit: -300 },
    { month: '2024-12', profit: 450 },
  ],
  drawdown_map: [
    { time: '2024-01-01', drawdown: 0 },
    { time: '2024-04-01', drawdown: 8.5 },
    { time: '2024-08-01', drawdown: 12.0 },
    { time: '2024-11-01', drawdown: 6.2 },
  ],
};

export default function EADetailPage({ params }: EADetailPageProps) {
  const ea = MOCK_EA;

  if (!ea) {
    notFound();
  }

  const gradeColors: Record<string, string> = {
    A: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    B: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
    C: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
    D: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
  };

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border bg-background/95 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <a href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight">
              <span className="text-primary">EA</span><span>SaaS</span>
            </a>
            <div className="flex items-center gap-4">
              <a href="/dashboard" className="px-4 py-2 text-sm font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition">
                Dashboard
              </a>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Left: Header & Stats */}
          <div className="lg:w-1/3 space-y-6">
            <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                  <ShieldAlert />
                </div>
                <div>
                  <h1 className="text-xl font-bold">{ea.name}</h1>
                  <p className="text-sm text-muted-foreground">v{ea.version} • {ea.seller.name}</p>
                </div>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">{ea.description}</p>

              <div className="mt-6 flex gap-2">
                {ea.tags.map((tag) => (
                  <span key={tag} className="px-2.5 py-1 rounded bg-secondary text-secondary-foreground text-xs font-medium">
                    {tag.replace('_', ' ')}
                  </span>
                ))}
              </div>

              <div className="mt-6 flex items-center justify-between pt-4 border-t border-border">
                <div>
                  <p className="text-xs text-muted-foreground">Harga</p>
                  <p className="text-lg font-bold">${ea.price}</p>
                </div>
                <button className="px-6 py-3 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition w-full">
                  Beli Sekarang
                </button>
              </div>
            </div>

            {/* Score Card */}
            <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
              <h3 className="font-semibold mb-4">EA Score & Risk Grade</h3>
              <div className="flex items-center justify-between mb-4">
                <span className="text-2xl font-bold">{ea.ea_score}</span>
                <span className={`px-3 py-1 rounded-full text-xs font-bold ${gradeColors[ea.risk_grade]}`}>
                  Grade {ea.risk_grade}
                </span>
              </div>
              <div className="w-full bg-secondary rounded-full h-2.5">
                <div className="bg-primary h-2.5 rounded-full" style={{ width: `${ea.ea_score}%` }}></div>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Skor dihitung dari Profit Factor (30%), Recovery Factor (40%), dan Stabilitas/Low Drawdown (30%).
              </p>
            </div>
          </div>

          {/* Right: Analytics */}
          <div className="lg:w-2/3 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <StatCard title="Net Profit" value={`$${ea.statistics.net_profit.toLocaleString()}`} icon={<TrendingUp className="w-5 h-5 text-green-600" />} />
              <StatCard title="Profit Factor" value={ea.statistics.profit_factor.toFixed(2)} icon={<Activity className="w-5 h-5 text-blue-600" />} />
              <StatCard title="Win Rate" value={`${ea.statistics.win_rate.toFixed(1)}%`} icon={<BarChartIcon className="w-5 h-5 text-purple-600" />} />
              <StatCard title="Max Drawdown" value={`${ea.statistics.max_drawdown}%`} icon={<ShieldAlert className="w-5 h-5 text-red-600" />} />
            </div>

            {/* Equity Curve */}
            <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
              <h3 className="font-semibold mb-4">Equity Curve</h3>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={ea.equity_curve}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="time" />
                    <YAxis />
                    <Tooltip />
                    <Line type="monotone" dataKey="equity" stroke="#3b82f6" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Monthly Heatmap */}
            <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
              <h3 className="font-semibold mb-4">Monthly Profit Heatmap (Jan–Des)</h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ea.monthly_heatmap}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="profit" fill="#3b82f6" radius={[4, 4, 0, 0]}>
                      {ea.monthly_heatmap.map((entry) => (
                        <Cell key={entry.month} fill={entry.profit >= 0 ? '#10b981' : '#ef4444'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Drawdown Map */}
            <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
              <h3 className="font-semibold mb-4">Drawdown Map</h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={ea.drawdown_map}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="time" />
                    <YAxis />
                    <Tooltip />
                    <Area type="monotone" dataKey="drawdown" stroke="#ef4444" fillOpacity={0.1} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Trade Statistics */}
            <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
              <h3 className="font-semibold mb-4">Statistik Trade</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Rata-rata Profit</span>
                  <span>$ {ea.statistics.avg_profit.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Rata-rata Loss</span>
                  <span className="text-red-600">$ {ea.statistics.avg_loss.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Trades</span>
                  <span>{ea.statistics.total_trades}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Durasi Rata-rata</span>
                  <span>{ea.statistics.avg_position_duration_min.toFixed(0)} menit</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon }: { title: string; value: string | number; icon: React.ReactNode }) {
  return (
    <div className="bg-secondary p-4 rounded-lg border border-border">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-muted-foreground">{title}</span>
        <div className="w-6 h-6 text-muted-foreground">{icon}</div>
      </div>
      <div className="text-lg font-bold">{value}</div>
    </div>
  );
}