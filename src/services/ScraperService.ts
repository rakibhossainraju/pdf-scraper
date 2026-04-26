import { Page } from "puppeteer";
import * as path from "path";
import { OUTPUT_DIR, TARGET_URLS, TIMEOUTS, DELAYS, SELECTORS } from "../config/constants";
import { ensureDirectoryExists, sanitizeFilename, fileExists } from "../utils/fs";
import { waitForEnter } from "../utils/cli";
import { PageHelper } from "../core/PageHelper";

export class ScraperService {
  private pageHelper: PageHelper;

  constructor(private page: Page) {
    this.pageHelper = new PageHelper(page);
  }

  async run(): Promise<void> {
    ensureDirectoryExists(OUTPUT_DIR);

    for (let i = 0; i < TARGET_URLS.length; i++) {
      const url = TARGET_URLS[i];
      console.log(`\n============================================================`);
      console.log(`Processing Book ${i + 1}/${TARGET_URLS.length}: ${url}`);
      console.log(`============================================================`);

      await this.page.goto(url, { waitUntil: "networkidle2", timeout: TIMEOUTS.GOTO });

      if (i === 0) {
        console.log("\n--- Manual Login Required ---");
        console.log("Please log in to your account in the browser window.");
        await waitForEnter("Press ENTER here once you are logged in and the page has loaded...\n> ");
      } else {
        await new Promise(resolve => setTimeout(resolve, DELAYS.INITIAL));
      }

      await this.processBook();
    }
  }

  private async processBook(): Promise<void> {
    await this.page.waitForSelector(SELECTORS.BOOK_TITLE, { timeout: TIMEOUTS.SELECTOR }).catch(() => null);

    const bookTitle = await this.page.evaluate((titleSelector) => {
      const h1 = document.querySelector<HTMLHeadingElement>(titleSelector);
      return h1 ? h1.innerText.trim() : "Untitled Book";
    }, SELECTORS.BOOK_TITLE);

    const bookFolderName = sanitizeFilename(bookTitle);
    const bookPath = path.join(OUTPUT_DIR, bookFolderName);
    ensureDirectoryExists(bookPath);

    console.log(`Book Title: ${bookTitle}`);

    await this.processOReillySidebar(bookPath);
  }

  private async processOReillySidebar(bookPath: string): Promise<void> {
    await this.page.waitForSelector(SELECTORS.NAV_BAR, { timeout: TIMEOUTS.SELECTOR }).catch(() => null);

    const articles = await this.page.evaluate((navBarSelector, navLinkSelector) => {
      const navBar = document.querySelector(navBarSelector);
      if (!navBar) return [];
      const links = Array.from(navBar.querySelectorAll(navLinkSelector));
      return links.map((link, index) => {
        return {
          index,
          title: (link as HTMLElement).innerText.trim() || `Article ${index + 1}`,
        };
      });
    }, SELECTORS.NAV_BAR, SELECTORS.NAV_LINK);

    console.log(`Found ${articles.length} articles in sidebar.`);

    for (let j = 0; j < articles.length; j++) {
      await this.processArticle(j, articles[j], bookPath, j + 1);
    }
  }

  private async processArticle(artIndex: number, articleInfo: any, bookPath: string, order: number): Promise<void> {
    const orderPrefix = order.toString().padStart(3, '0');
    let articleTitle = articleInfo.title.replace(/\s+/g, " ").trim();

    if (!/^\d{3}\b/.test(articleTitle)) {
        articleTitle = `${orderPrefix} - ${articleTitle}`;
    }

    const filename = sanitizeFilename(articleTitle) + ".pdf";
    const outputPath = path.join(bookPath, filename);

    if (fileExists(outputPath)) {
      console.log(`  Skipping (exists): ${articleInfo.title}`);
      return;
    }

    console.log(`  Processing article ${artIndex + 1}: ${articleInfo.title}...`);
    
    if (this.page.isClosed()) {
        console.error("  Error: Page is closed. Aborting article.");
        return;
    }

    const oldUrl = this.page.url();

    await new Promise(resolve => setTimeout(resolve, DELAYS.STABILITY));

    try {
        await this.page.evaluate((navBarSelector, navLinkSelector, aIdx) => {
            const navBar = document.querySelector(navBarSelector);
            if (!navBar) throw new Error("Nav bar not found");
            const links = Array.from(navBar.querySelectorAll(navLinkSelector));
            const link = links[aIdx] as HTMLElement;
            if (link) {
                link.scrollIntoView({ block: 'center' });
                link.click();
            } else {
                throw new Error("Article link not found");
            }
        }, SELECTORS.NAV_BAR, SELECTORS.NAV_LINK, artIndex);

        try {
            await this.page.waitForFunction((old) => window.location.href !== old, { timeout: TIMEOUTS.URL_CHANGE }, oldUrl);
        } catch (e) {
            // Might be a slow change or same URL with hash change
        }

        await this.page.waitForSelector(SELECTORS.CONTENT, { timeout: TIMEOUTS.SELECTOR }).catch(() => null);

        // await this.pageHelper.selectJavaScriptTabs(); // Not needed for O'Reilly
        await this.pageHelper.fullPageScroll();
        await this.pageHelper.waitForImages();

        await new Promise((resolve) => setTimeout(resolve, DELAYS.PDF_PREPARATION));

        await this.pageHelper.applyIsolationStyle();
        await this.pageHelper.generatePdf(outputPath);
        console.log(`    Saved: ${outputPath}`);
        await this.pageHelper.removeIsolationStyle();
    } catch (error) {
        console.error(`    Error processing article ${articleInfo.title}:`, error);
    }
  }
}
