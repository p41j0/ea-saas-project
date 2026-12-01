import * as cheerio from 'cheerio';
import { ParseResultSchema, HeaderSchema, StatisticsSchema, DealSchema } from './schema';

export interface CheerioParseOptions {
  html: string;
  source: 'mt4' | 'mt5' | 'auto';
}

export interface CheerioParseResult {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * Parser utama menggunakan Cheerio untuk membaca file HTML Strategy Tester Report
 * dari MetaTrader 4/5. Diekstrak:
 * 1. Header: symbol, timeframe, periode backtest, parameter input EA
 * 2. Statistik: net profit, profit factor, recovery factor, max drawdown, Sharpe ratio
 * 3. Tabel deals/trades: waktu, tipe, harga, lot, profit, balance
 */
export function parseWithCheerio({ html, source }: CheerioParseOptions): CheerioParseResult {
  try {
    const $ = cheerio.load(html);
    const bodyText = ($('body').text() || '').replace(/\s+/g, ' ');

    // Deteksi apakah ini MT5 atau MT4 berdasarkan judul dan konten
    const isMT5 = detectMT5($, bodyText);

    // --- 1. Header extraction ---
    const header = extractHeader(bodyText, isMT5);

    // --- 2. Input parameters ---
    const inputParameters = extractInputParameters($);

    // --- 3. Statistics ---
    const statistics = extractStatistics(bodyText);

    // --- 4. Deals / Trades table ---
    const deals = extractDeals($);

    const result = {
      header,
      input_parameters: inputParameters,
      statistics,
      deals,
      raw_file_valid: true,
    };

    // Validasi hasil parsing dengan Zod schema
    const parsed = ParseResultSchema.safeParse(result);
    if (!parsed.success) {
      const errorMsg = parsed.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ');
      return { success: false, error: `Validasi data gagal: ${errorMsg}` };
    }

    return { success: true, data: parsed.data };
  } catch (err: any) {
    return { success: false, error: err.message ?? 'Parser Cheerio gagal' };
  }
}

/**
 * Deteksi apakah laporan berasal dari MT5 atau MT4.
 * MT5 biasanya memiliki label "Metatrader 5" dan format yang berbeda.
 */
function detectMT5($: any, bodyText: string): boolean {
  const title = $('title').text() || '';
  const combined = (title + ' ' + bodyText.slice(0, 1000)).toLowerCase();
  return combined.includes('metatrader 5') || combined.includes('mt5');
}

/**
 * Ekstrak header informasi: symbol, timeframe, periode, deposit, leverage.
 */
function extractHeader(bodyText: string, isMT5: boolean) {
  let symbol = '';
  let timeframe = '';
  let periodFrom = '';
  let periodTo = '';
  let deposit: number | undefined;
  let leverage: string | undefined;

  if (isMT5) {
    // MT5 format: "Symbol: EURUSD", "Timeframe: H1", "From: 2024.01.01", "To: 2024.12.31"
    const mSymbol = bodyText.match(/Symbol:\s*([A-Z0-9]+)/i);
    const mTf = bodyText.match(/Timeframe:\s*([A-Z0-9]+)/i);
    const mFrom = bodyText.match(/From:\s*([\d\.]+)/i);
    const mTo = bodyText.match(/To:\s*([\d\.]+)/i);
    symbol = mSymbol?.[1] ?? '';
    timeframe = mTf?.[1] ?? '';
    periodFrom = mFrom?.[1] ?? '';
    periodTo = mTo?.[1] ?? '';
  } else {
    // MT4 format: "Symbol: EURUSD,H1" atau terpisah, "Period: 2024.01.01 – 2024.12.31"
    const mSymbol = bodyText.match(/Symbol:\s*([A-Z0-9]+)/i);
    const mTf = bodyText.match(/,\s*([A-Z0-9]+)\b/);
    const mPeriod = bodyText.match(/Period:\s*([\d\.]+)\s*[\u2013\-]\s*([\d\.]+)/i);
    symbol = mSymbol?.[1] ?? '';
    timeframe = mTf?.[1] ?? '';
    periodFrom = mPeriod?.[1] ?? '';
    periodTo = mPeriod?.[2] ?? '';
  }

  const mDeposit = bodyText.match(/Deposit:\s*([\d,\.]+)/i);
  if (mDeposit) deposit = parseFloat(mDeposit[1].replace(/[,\s]/g, ''));
  const mLeverage = bodyText.match(/Leverage:\s*([\d:]+)/i);
  if (mLeverage) leverage = mLeverage[1];

  const header = { symbol, timeframe, period_from: periodFrom, period_to: periodTo, deposit, leverage };
  HeaderSchema.parse(header);
  return header;
}

/**
 * Ekstrak parameter input EA dari tabel input parameters.
 * MT4/MT5 menyimpan parameter EA dalam tabel terpisah.
 */
function extractInputParameters($: any): Record<string, any> {
  const params: Record<string, any> = {};

  // Cari tabel yang berisi parameter input (biasanya label dan nilai dalam td)
  $('table tr').each((_: number, el: any) => {
    const cells = $(el).find('td, th');
    if (cells.length >= 2) {
      const key = $(cells[0]).text().trim();
      const val = $(cells[1]).text().trim();
      if (key && val && key.toLowerCase() !== 'parameter') {
        params[key] = coerceValue(val);
      }
    }
  });

  // Jika tidak ada tabel parameter, coba cari dari div/class input-param
  if (Object.keys(params).length === 0) {
    $('.input-param, .input-parameter, tr.input-row').each((_: number, el: any) => {
      const key = $(el).find('.param-name, .label, td:first-child').text().trim();
      const val = $(el).find('.param-value, .value, td:last-child').text().trim();
      if (key && val) {
        params[key] = coerceValue(val);
      }
    });
  }

  return params;
}

/**
 * Ekstrak statistik backtest dari teks halaman.
 * Mencari pola: Net Profit, Profit Factor, Recovery Factor, Sharpe Ratio, Drawdown, dll.
 */
function extractStatistics(text: string) {
  const stats: any = {};

  const pick = (pattern: RegExp): number | undefined => {
    const m = text.match(pattern);
    return m ? parseFloat(m[1].replace(/[,\s%]/g, '')) : undefined;
  };

  stats.net_profit = pick(/Net\s*Profit:\s*([\d,\.\-]+)/i) ?? pick(/Net\s*profit[:\s]+([\d,\.\-]+)/i);
  stats.profit_factor = pick(/Profit\s*Factor:\s*([\d,\.]+)/i);
  stats.recovery_factor = pick(/Recovery\s*Factor:\s*([\d,\.]+)/i);
  stats.sharpe_ratio = pick(/Sharpe\s*Ratio:\s*([\d,\.\-]+)/i);
  stats.drawdown_relative = pick(/Drawdown:\s*[\d,\.\s]+\s*\(([\d,\.]+)%/i)
    ?? pick(/Maximal\s*drawdown:\s*[\d,\.\s]+\s*\(([\d,\.]+)%/i);
  stats.drawdown_absolute = pick(/Drawdown:\s*([\d,\.\-]+)/i);
  stats.drawdown_maximal = pick(/Maximal\s*drawdown:\s*([\d,\.\-]+)/i);

  const total = pick(/Total\s*trades:\s*(\d+)/i) ?? pick(/Total\s*trades[:\s]+(\d+)/i);
  const profitTrades = pick(/Profit\s*trades:\s*(\d+)/i);
  const lossTrades = pick(/Loss\s*trades:\s*(\d+)/i);

  if (total && profitTrades !== undefined) {
    stats.win_rate = (profitTrades / total) * 100;
  }
  stats.total_trades = total;
  stats.profit_trades = profitTrades;
  stats.loss_trades = lossTrades;

  StatisticsSchema.parse(stats);
  return stats;
}

/**
 * Ekstrak tabel deals/trades dari HTML.
 * Mencari tabel dengan header yang mengandung Time, Type, Price, Lots, Profit, Balance.
 */
function extractDeals($: any) {
  const deals: any[] = [];

  $('table').each((_: number, tableEl: any) => {
    const $table = $(tableEl);
    const headerText = $table.find('th')
      .map((_: number, th: any) => $(th).text().trim().toLowerCase())
      .get()
      .join(' | ');

    // Hanya proses tabel yang terlihat seperti tabel deals
    if (/time.*type.*profit.*balance/.test(headerText)) {
      $table.find('tbody tr').each((_: number, rowEl: any) => {
        const cells = $(rowEl).find('td');
        if (cells.length >= 6) {
          const rawType = $(cells[2] ?? cells[1]).text().trim().toLowerCase();
          let type: 'buy' | 'sell' | 'balance' | 'credit' = 'buy';
          if (rawType.includes('sell')) type = 'sell';
          if (rawType.includes('balance') || rawType.includes('deposit')) type = 'balance';

          const deal = {
            ticket: $(cells[0]).text().trim() || undefined,
            time: $(cells[1]).text().trim(),
            type,
            price: parseFloat($(cells[3]).text().replace(/[^\d.\-]/g, '')) || 0,
            lots: parseFloat($(cells[4]).text().replace(/[^\d.]/g, '')) || 0,
            sl: null,
            tp: null,
            profit: parseFloat($(cells[cells.length - 3]).text().replace(/[,\s%]/g, '')) || 0,
            balance: parseFloat($(cells[cells.length - 1]).text().replace(/[,\s%]/g, '')) || 0,
            comment: $(cells[cells.length - 2]).text().trim() || undefined,
          };

          const validated = DealSchema.safeParse(deal);
          if (validated.success) {
            deals.push(validated.data);
          }
        }
      });
    }
  });

  return deals;
}

/**
 * Konversi nilai string ke tipe yang sesuai (number, boolean, atau string).
 */
function coerceValue(val: string) {
  if (/^\d+$/.test(val)) return parseInt(val, 10);
  if (/^\d+\.\d+$/.test(val)) return parseFloat(val);
  if (val.toLowerCase() === 'true') return true;
  if (val.toLowerCase() === 'false') return false;
  return val;
}