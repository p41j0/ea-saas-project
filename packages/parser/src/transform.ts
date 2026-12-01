/**
 * Transformasi hasil parsing mentah menjadi format analitik yang siap digunakan
 * oleh komponen Recharts (equity curve, monthly heatmap, drawdown map, trade statistics).
 */

export interface EquityPoint {
  time: string;
  balance: number;
  equity: number;
}

export interface MonthlyHeatmapPoint {
  month: string;
  profit: number;
}

export interface DrawdownPoint {
  time: string;
  drawdown: number;
}

export interface TradeStatistics {
  win_rate: number;
  avg_profit: number;
  avg_loss: number;
  avg_position_duration_min: number;
}

export interface AnalyticsResult {
  equity_curve: EquityPoint[];
  monthly_heatmap: MonthlyHeatmapPoint[];
  drawdown_map: DrawdownPoint[];
  trade_statistics: TradeStatistics;
}

/**
 * Mengubah parsed data dari parser menjadi format analitik.
 * - equity_curve: kurva saldo dan equity dari waktu ke waktu
 * - monthly_heatmap: profit per bulan (Jan–Des)
 * - drawdown_map: drawdown kumulatif dari waktu ke waktu
 * - trade_statistics: win rate, avg profit/loss, durasi rata-rata posisi
 */
export function transformToAnalytics(parsed: any): AnalyticsResult {
  const deals = parsed.deals ?? [];

  // --- Equity curve ---
  const equityCurve: EquityPoint[] = [];
  deals.forEach((d: any) => {
    equityCurve.push({
      time: d.time,
      balance: d.balance,
      equity: d.balance + (d.profit || 0),
    });
  });

  // --- Monthly heatmap (profit per bulan, format YYYY-MM) ---
  const monthly: Record<string, number> = {};
  deals.forEach((d: any) => {
    const month = d.time.slice(0, 7); // Ambil "YYYY-MM"
    monthly[month] = (monthly[month] || 0) + d.profit;
  });
  const monthlyHeatmap: MonthlyHeatmapPoint[] = Object.entries(monthly)
    .map(([month, profit]) => ({ month, profit }))
    .sort((a, b) => a.month.localeCompare(b.month));

  // --- Drawdown map ---
  let peak = 0;
  const drawdownMap: DrawdownPoint[] = deals.map((d: any) => {
    peak = Math.max(peak, d.balance);
    const dd = peak > 0 ? ((peak - d.balance) / peak) * 100 : 0;
    return { time: d.time, drawdown: dd };
  });

  // --- Trade statistics ---
  const profitTrades = deals.filter((d: any) => d.profit > 0);
  const lossTrades = deals.filter((d: any) => d.profit < 0);

  // Hitung durasi rata-rata posisi (selisih waktu antara deal berurutan)
  const durations = deals.slice(1).map((d: any, i: number) => {
    const curr = new Date(d.time).getTime();
    const prev = new Date(deals[i].time).getTime();
    return curr - prev;
  }).filter((x: number) => x > 0);

  const avgDurationMs = durations.length
    ? durations.reduce((a: number, b: number) => a + b, 0) / durations.length
    : 0;

  return {
    equity_curve: equityCurve,
    monthly_heatmap: monthlyHeatmap,
    drawdown_map: drawdownMap,
    trade_statistics: {
      win_rate: profitTrades.length / Math.max(deals.length, 1) * 100,
      avg_profit: profitTrades.length
        ? profitTrades.reduce((a: number, b: any) => a + b.profit, 0) / profitTrades.length
        : 0,
      avg_loss: lossTrades.length
        ? lossTrades.reduce((a: number, b: any) => a + b.profit, 0) / lossTrades.length
        : 0,
      avg_position_duration_min: avgDurationMs / 1000 / 60,
    },
  };
}