import puppeteer from 'puppeteer';

export interface PuppeteerParseResult {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * Fallback parser menggunakan Puppeteer ketika Cheerio gagal.
 * Muat HTML dalam browser headless lalu ekstraksi teks dan struktur DOM.
 * Digunakan untuk file HTML yang kompleks dengan JavaScript-rendered content.
 */
export async function parseWithPuppeteer(html: string): Promise<PuppeteerParseResult> {
  let browser;
  try {
    browser = await puppeteer.launch({
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      headless: true,
    });

    const page = await browser.newPage();

    // Hardening: laporan Strategy Tester murni lokal (dimuat via data URI),
    // jadi tidak ada alasan untuk akses jaringan keluar. Blok semua request
    // jaringan; hanya biarkan data: dan about:blank berjalan.
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const protocol = new URL(request.url()).protocol;
      if (protocol === 'data:' || protocol === 'about:') {
        request.continue();
      } else {
        request.abort();
      }
    });

    // Set viewport agar konsisten
    await page.setViewport({ width: 1280, height: 800 });

    // Muat HTML sebagai data URI
    const dataUri = 'data:text/html;base64,' + Buffer.from(html).toString('base64');
    await page.goto(dataUri, { waitUntil: 'networkidle0', timeout: 30000 });

    // Ekstraksi data dari halaman yang telah dirender
    const extracted = await page.evaluate(() => {
      const text = document.body.innerText.replace(/\s+/g, ' ');

      // Cari tabel deals
      const deals: any[] = [];
      const tables = document.querySelectorAll('table');
      tables.forEach((table) => {
        const headers = Array.from(table.querySelectorAll('th'))
          .map(th => th.textContent?.trim().toLowerCase() ?? '')
          .join(' | ');
        if (/time.*type.*profit.*balance/.test(headers)) {
          const rows = table.querySelectorAll('tbody tr');
          rows.forEach((row) => {
            const cells = row.querySelectorAll('td');
            if (cells.length >= 6) {
              deals.push({
                ticket: cells[0]?.textContent?.trim() || undefined,
                time: cells[1]?.textContent?.trim() || '',
                type: (cells[2]?.textContent?.trim().toLowerCase() || '').includes('sell') ? 'sell' : 'buy',
                price: parseFloat(cells[3]?.textContent?.replace(/[^\d.\-]/g, '') || '0') || 0,
                lots: parseFloat(cells[4]?.textContent?.replace(/[^\d.]/g, '') || '0') || 0,
                profit: parseFloat(cells[cells.length - 3]?.textContent?.replace(/[,\s%]/g, '') || '0') || 0,
                balance: parseFloat(cells[cells.length - 1]?.textContent?.replace(/[,\s%]/g, '') || '0') || 0,
              });
            }
          });
        }
      });

      return {
        rawText: text.slice(0, 10000),
        deals,
        url: window.location.href,
        title: document.title,
      };
    });

    return { success: true, data: extracted };
  } catch (err: any) {
    return { success: false, error: err.message ?? 'Puppeteer fallback gagal' };
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}