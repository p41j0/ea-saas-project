import { z } from 'zod';

/**
 * Skema validasi untuk setiap deal/trade yang diekstrak dari HTML backtest.
 * Memastikan waktu, tipe, harga, lot, profit, dan balance selalu tersedia.
 */
export const DealSchema = z.object({
  ticket: z.string().optional(),
  time: z.string().describe('Waktu eksekusi trade dalam format string'),
  type: z.enum(['buy', 'sell', 'balance', 'credit', 'deposit', 'withdrawal']),
  price: z.number().describe('Harga eksekusi'),
  lots: z.number().positive().describe('Volume lot trading'),
  sl: z.number().nullable().optional().describe('Stop Loss level'),
  tp: z.number().nullable().optional().describe('Take Profit level'),
  profit: z.number().describe('Profit/loss dari trade'),
  balance: z.number().describe('Saldo akun setelah trade'),
  comment: z.string().optional(),
});

/**
 * Skema header backtest: symbol, timeframe, periode, dan parameter input EA.
 */
export const HeaderSchema = z.object({
  symbol: z.string().describe('Simbol trading, misal EURUSD, XAUUSD'),
  timeframe: z.string().describe('Timeframe, misal M15, H1, D1'),
  period_from: z.string().describe('Tanggal mulai backtest'),
  period_to: z.string().describe('Tanggal akhir backtest'),
  deposit: z.number().optional().describe('Deposit awal'),
  leverage: z.string().optional().describe('Leverage akun'),
  model: z.string().optional().describe('Model backtest (every tick, open prices, etc)'),
  bars: z.number().optional().describe('Jumlah bar yang digunakan'),
});

/**
 * Skema statistik backtest: net profit, profit factor, recovery factor, max drawdown, Sharpe ratio.
 */
export const StatisticsSchema = z.object({
  gross_profit: z.number().optional(),
  gross_loss: z.number().optional(),
  net_profit: z.number().describe('Net profit total backtest'),
  profit_factor: z.number().optional().describe('Profit factor (gross profit / gross loss)'),
  expected_payoff: z.number().optional(),
  drawdown_absolute: z.number().optional().describe('Max drawdown dalam nilai absolut'),
  drawdown_maximal: z.number().optional(),
  drawdown_relative: z.number().optional().describe('Max drawdown dalam persentase'),
  recovery_factor: z.number().optional().describe('Recovery factor (net profit / max drawdown)'),
  sharpe_ratio: z.number().optional().describe('Sharpe ratio untuk ukuran risiko-adjusted return'),
  total_trades: z.number().optional(),
  profit_trades: z.number().optional(),
  loss_trades: z.number().optional(),
  win_rate: z.number().optional().describe('Persentase trades yang profit'),
});

/**
 * Skema hasil parsing lengkap yang dikembalikan engine parser.
 */
export const ParseResultSchema = z.object({
  header: HeaderSchema,
  input_parameters: z.record(z.union([z.string(), z.number(), z.boolean()])).describe('Parameter input EA dari laporan backtest'),
  statistics: StatisticsSchema,
  deals: z.array(DealSchema).describe('Tabel deals/trades dari backtest'),
  equity_curve: z.array(z.object({
    time: z.string(),
    balance: z.number(),
    equity: z.number(),
  })).optional().describe('Kurva equity dari waktu ke waktu'),
  raw_file_valid: z.boolean().default(true).describe('Apakah file HTML valid dan dapat diparse'),
});

export type ParseResult = z.infer<typeof ParseResultSchema>;
export type Header = z.infer<typeof HeaderSchema>;
export type Statistics = z.infer<typeof StatisticsSchema>;
export type Deal = z.infer<typeof DealSchema>;