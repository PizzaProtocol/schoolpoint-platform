import { chromium, type Browser } from 'playwright';

let browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (browser && browser.isConnected()) {
    return browser;
  }

  browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
  });

  return browser;
}

const RENDER_TIMEOUT = 30_000;

/**
 * Render HTML to PDF using Playwright.
 *
 * The HTML is loaded into a browser page, Paged.js handles pagination,
 * and the result is exported as a PDF.
 */
export async function renderPdf(html: string): Promise<Buffer> {
  const b = await getBrowser();
  const page = await b.newPage();

  try {
    // Set the HTML content
    await page.setContent(html, {
      waitUntil: 'networkidle',
      timeout: RENDER_TIMEOUT,
    });

    // Wait for Paged.js to finish pagination if present
    await page.waitForFunction(
      () => {
        // Check if Paged.js has finished
        const pagedReady = document.querySelector('.pagedjs_page');
        const noPaged = !document.querySelector('[data-pagedjs-page]') ||
                        document.querySelectorAll('.pagedjs_page').length > 0;
        return pagedReady || noPaged;
      },
      { timeout: RENDER_TIMEOUT },
    ).catch(() => {
      // Paged.js not present or timeout — proceed anyway
    });

    // Small delay for final render
    await page.waitForTimeout(500);

    // Generate PDF
    const pdfBuffer = await page.pdf({
      format: 'A4',
      margin: {
        top: '20mm',
        right: '18mm',
        bottom: '25mm',
        left: '18mm',
      },
      printBackground: true,
      preferCSSPageSize: true,
    });

    return Buffer.from(pdfBuffer);
  } finally {
    await page.close();
  }
}

/**
 * Graceful shutdown.
 */
export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}
