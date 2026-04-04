import { Page } from "puppeteer";
import * as path from "path";
import { OUTPUT_DIR, TARGET_URLS, TIMEOUTS, DELAYS } from "../config/constants";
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
    await this.page.waitForSelector('.ant-layout-sider-children h2', { timeout: TIMEOUTS.SELECTOR }).catch(() => null);

    const bookTitle = await this.page.evaluate(() => {
      const h2 = document.querySelector<HTMLHeadingElement>('.ant-layout-sider-children h2');
      return h2 ? h2.innerText.trim() : "Untitled Book";
    });

    const bookFolderName = sanitizeFilename(bookTitle);
    const bookPath = path.join(OUTPUT_DIR, bookFolderName);
    ensureDirectoryExists(bookPath);

    console.log(`Book Title: ${bookTitle}`);

    const sidebarType = await this.page.evaluate(() => {
      const expandables = document.querySelectorAll('div[role="menuitem"][aria-expanded]');
      return expandables.length > 0 ? "nested" : "flat";
    });

    console.log(`Sidebar type: ${sidebarType}`);

    if (sidebarType === "nested") {
      await this.processNestedSidebar(bookPath);
    } else {
      await this.processFlatSidebar(bookPath);
    }
  }

  private async processNestedSidebar(bookPath: string): Promise<void> {
    const chapters = await this.page.evaluate(() => {
      const chapterEls = Array.from(document.querySelectorAll<HTMLDivElement>('div[role="menuitem"][aria-expanded]'));
      return chapterEls.map((el, index) => {
        const num = el.querySelector('i')?.innerText || el.querySelector('span')?.innerText || "";
        const name = el.querySelector('strong')?.innerText || el.innerText;
        
        let fullTitle = `${num} ${name}`.trim();
        if (num && name.startsWith(num)) {
            fullTitle = name.trim();
        }

        return {
          index,
          title: fullTitle,
        };
      });
    });

    console.log(`Found ${chapters.length} nested chapters.`);

    for (let i = 0; i < chapters.length; i++) {
      const chapter = chapters[i];
      const chapterPrefix = (i + 1).toString().padStart(2, '0');
      
      let cleanChapterTitle = chapter.title;
      if (!/^\d{2}\s/.test(cleanChapterTitle)) {
          cleanChapterTitle = `${chapterPrefix} - ${cleanChapterTitle}`;
      }

      const chapterFolderName = sanitizeFilename(cleanChapterTitle);
      const chapterPath = path.join(bookPath, chapterFolderName);
      ensureDirectoryExists(chapterPath);

      console.log(`\n--- Chapter ${i + 1}/${chapters.length}: ${chapter.title} ---`);

      const chapterHandles = await this.page.$$('div[role="menuitem"][aria-expanded]');
      const chapterHandle = chapterHandles[i];
      if (chapterHandle) {
        const isExpanded = await this.page.evaluate(el => el.getAttribute('aria-expanded') === 'true', chapterHandle);
        if (!isExpanded) {
          await this.page.evaluate(el => el.scrollIntoView({ block: 'center' }), chapterHandle);
          await chapterHandle.click().catch(() => null);
          await new Promise(resolve => setTimeout(resolve, DELAYS.CHAPTER_CLICK));
        }
      }

      const articles = await this.page.evaluate((chapterIndex) => {
        const chapterEls = Array.from(document.querySelectorAll<HTMLDivElement>('div[role="menuitem"][aria-expanded]'));
        const chapterEl = chapterEls[chapterIndex];
        let menuUl = chapterEl?.parentElement?.querySelector('ul[role="menu"]');
        if (!menuUl) {
           let next = chapterEl?.parentElement?.nextElementSibling;
           while (next && next.tagName !== 'UL') next = next.nextElementSibling;
           if (next?.getAttribute('role') === 'menu') menuUl = next;
        }
        if (!menuUl) return [];
        const articleEls = Array.from(menuUl.querySelectorAll<HTMLLIElement>('li[role="menuitem"]'));
        return articleEls.map((el, artIndex) => {
          const num = el.querySelector('i')?.innerText.trim() || "";
          const name = el.querySelector('strong')?.innerText.trim() || el.innerText.trim();
          
          let title = name;
          if (num && !name.startsWith(num)) {
            title = `${num} - ${name}`;
          }
          return {
            artIndex,
            title
          };
        });
      }, i);

      for (let j = 0; j < articles.length; j++) {
        await this.processArticle(i, j, articles[j], chapterPath, "nested", j + 1);
      }
    }
  }

  private async processFlatSidebar(bookPath: string): Promise<void> {
    const articles = await this.page.evaluate(() => {
      const articleEls = Array.from(document.querySelectorAll<HTMLLIElement>('li[role="menuitem"]'));
      return articleEls.map((el, artIndex) => {
        const num = el.querySelector('i')?.innerText.trim() || "";
        const name = el.querySelector('strong')?.innerText.trim() || el.innerText.trim();
        
        let title = name;
        if (num && !name.startsWith(num)) {
          title = `${num} - ${name}`;
        }
        return {
          artIndex,
          title
        };
      });
    });

    console.log(`Found ${articles.length} articles.`);

    for (let j = 0; j < articles.length; j++) {
      await this.processArticle(-1, j, articles[j], bookPath, "flat", j + 1);
    }
  }

  private async processArticle(chapterIndex: number, artIndex: number, articleInfo: any, chapterPath: string, type: "nested" | "flat", order: number): Promise<void> {
    const orderPrefix = order.toString().padStart(2, '0');
    let articleTitle = articleInfo.title.replace(/\s+/g, " ").trim();

    if (!/^\d{2}\b/.test(articleTitle)) {
        articleTitle = `${orderPrefix} - ${articleTitle}`;
    }

    const filename = sanitizeFilename(articleTitle) + ".pdf";
    const outputPath = path.join(chapterPath, filename);

    if (fileExists(outputPath)) {
      console.log(`  Skipping (exists): ${articleInfo.title}`);
      return;
    }

    console.log(`  Processing article ${artIndex + 1}: ${articleInfo.title}...`);
    
    // Check if page is closed
    if (this.page.isClosed()) {
        console.error("  Error: Page is closed. Aborting article.");
        return;
    }

    const oldUrl = this.page.url();

    await new Promise(resolve => setTimeout(resolve, DELAYS.STABILITY)); // Delay for stability

    try {
        await this.page.evaluate((cIdx, aIdx, sidebarType) => {
            let artEl: HTMLElement | null = null;
            if (sidebarType === "nested") {
                const chapterEls = Array.from(document.querySelectorAll('div[role="menuitem"][aria-expanded]'));
                const chapterEl = chapterEls[cIdx];
                let menuUl = chapterEl?.parentElement?.querySelector('ul[role="menu"]');
                if (!menuUl) {
                    let next = chapterEl?.parentElement?.nextElementSibling;
                    while (next && next.tagName !== 'UL') next = next.nextElementSibling;
                    if (next?.getAttribute('role') === 'menu') menuUl = next;
                }
                if (menuUl) {
                    const articleEls = Array.from(menuUl.querySelectorAll('li[role="menuitem"]'));
                    artEl = articleEls[aIdx] as HTMLElement;
                }
            } else {
                const articleEls = Array.from(document.querySelectorAll('li[role="menuitem"]'));
                artEl = articleEls[aIdx] as HTMLElement;
            }

            if (artEl) {
                artEl.scrollIntoView({ block: 'center' });
                artEl.click();
            } else {
                throw new Error("Article element not found");
            }
        }, chapterIndex, artIndex, type);

        try {
            await this.page.waitForFunction((old) => window.location.href !== old, { timeout: TIMEOUTS.URL_CHANGE }, oldUrl);
        } catch (e) {
            // Might already be on the correct page or it's slow
        }

        await this.page.waitForSelector("article", { timeout: TIMEOUTS.SELECTOR }).catch(() => null);

        await this.pageHelper.selectJavaScriptTabs();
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
