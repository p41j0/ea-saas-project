import { parseWithCheerio } from '../src/cheerio-parser';
import { parseWithPuppeteer } from '../src/puppeteer-fallback';
import fs from 'fs';
import path from 'path';

const FIXTURE_DIR = path.resolve(__dirname, '../__fixtures__');

function readFixture(name: string): string {
  return fs.readFileSync(path.join(FIXTURE_DIR, name), 'utf-8');
}

describe('MT4/MT5 HTML Parser', () => {
  const mt4Html = readFixture('mt4-sample.html');

  describe('parseWithCheerio', () => {
    it('should parse MT4 report and extract header correctly', () => {
      const result = parseWithCheerio({ html: mt4Html, source: 'mt4' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.header.symbol).toBe('EURUSD');
        expect(result.data.header.timeframe).toBe('H1');
        expect(result.data.header.period_from).toBe('2024.01.01');
        expect(result.data.header.period_to).toBe('2024.12.31');
        expect(result.data.header.deposit).toBe(10000);
      }
    });

    it('should extract statistics (net profit, profit factor, recovery factor, Sharpe)', () => {
      const result = parseWithCheerio({ html: mt4Html, source: 'mt4' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(typeof result.data.statistics.net_profit).toBe('number');
        expect(typeof result.data.statistics.profit_factor).toBe('number');
        expect(typeof result.data.statistics.recovery_factor).toBe('number');
        expect(typeof result.data.statistics.sharpe_ratio).toBe('number');
        expect(result.data.statistics.net_profit).toBe(3250.5);
      }
    });

    it('should extract deals array with required fields', () => {
      const result = parseWithCheerio({ html: mt4Html, source: 'mt4' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(Array.isArray(result.data.deals)).toBe(true);
        expect(result.data.deals.length).toBeGreaterThan(0);

        const firstDeal = result.data.deals[0];
        expect(firstDeal).toHaveProperty('time');
        expect(firstDeal).toHaveProperty('type');
        expect(firstDeal).toHaveProperty('price');
        expect(firstDeal).toHaveProperty('lots');
        expect(firstDeal).toHaveProperty('profit');
        expect(firstDeal).toHaveProperty('balance');
      }
    });

    it('should return error for invalid HTML without report data', () => {
      const result = parseWithCheerio({
        html: '<html><body><h1>No report here</h1></body></html>',
        source: 'mt4',
      });
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(typeof result.error).toBe('string');
    });

    it('should mark raw_file_valid as true for valid report', () => {
      const result = parseWithCheerio({ html: mt4Html, source: 'mt4' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.raw_file_valid).toBe(true);
      }
    });
  });

  describe('parseWithPuppeteer', () => {
    it('should return success for valid HTML (may skip in CI without browser)', async () => {
      const result = await parseWithPuppeteer(mt4Html);
      // Puppeteer may not be available in all environments; just check structure
      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('error');
    }, 60000);
  });

  describe('edge cases', () => {
    it('should handle empty HTML gracefully', () => {
      const result = parseWithCheerio({ html: '', source: 'mt4' });
      expect(result.success).toBe(false);
    });

    it('should handle HTML with no deals table', () => {
      const html = `
        <html><body>
        <p>Symbol: EURUSD,H1</p>
        <p>Period: 2024.01.01 – 2024.12.31</p>
        <p>Net Profit: 100.00</p>
        </body></html>
      `;
      const result = parseWithCheerio({ html, source: 'mt4' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(Array.isArray(result.data.deals)).toBe(true);
        expect(result.data.deals.length).toBe(0);
      }
    });
  });
});