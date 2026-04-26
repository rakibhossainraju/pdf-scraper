import { Page } from "puppeteer";
import { ISOLATION_CSS, LAYOUT, TIMEOUTS, DELAYS, SELECTORS } from "../config/constants";

export class PageHelper {
  constructor(private page: Page) {}

  async selectJavaScriptTabs(): Promise<void> {
    // This was ByteByteGo specific, might not be needed for O'Reilly
    // Keeping it but it will likely do nothing
    await this.page.evaluate(() => {
      const jsTabs = Array.from(document.querySelectorAll(".ant-tabs div.ant-tabs-tab[data-node-key='1']"));
      jsTabs.forEach(tab => (tab as HTMLElement).click());
    });
  }

  async fullPageScroll(): Promise<void> {
    try {
      await this.page.evaluate(async (distance, interval, safetyCap) => {
        await new Promise<void>((resolve) => {
          let totalHeight = 0;
          const timer = setInterval(() => {
            const scrollHeight = document.body.scrollHeight;
            window.scrollBy(0, distance);
            totalHeight += distance;
            if (totalHeight >= scrollHeight || totalHeight > safetyCap) {
              clearInterval(timer);
              window.scrollTo(0, 0);
              resolve();
            }
          }, interval);
        });
      }, LAYOUT.SCROLL_DISTANCE, DELAYS.SCROLL_INTERVAL, LAYOUT.SCROLL_SAFETY_CAP);
    } catch (e) {
      console.warn("Full page scroll interrupted or failed:", e);
    }
  }

  async waitForImages(): Promise<void> {
    try {
      await this.page.evaluate(async (timeout) => {
        const images = Array.from(document.querySelectorAll("img"));
        await Promise.all(
          images.map((img) => {
            if (img.complete) return Promise.resolve();
            return new Promise((resolve) => {
              img.addEventListener("load", resolve);
              img.addEventListener("error", resolve);
              setTimeout(resolve, timeout);
            });
          })
        );
      }, TIMEOUTS.IMAGE_LOAD);
    } catch (e) {}
  }

  async applyIsolationStyle(): Promise<void> {
    await this.page.evaluate((css, articleWidth, contentSelector) => {
      const existing = document.getElementById("__pdf-isolation-style__");
      if (existing) existing.remove();
      const style = document.createElement("style");
      style.id = "__pdf-isolation-style__";
      style.textContent = css;
      document.head.appendChild(style);
      
      const content = document.querySelector(contentSelector) as HTMLElement;
      if (content) {
        content.style.width = `${articleWidth}px`;
        content.style.minWidth = `${articleWidth}px`;
        content.style.position = 'absolute';
        content.style.left = '0';
        content.style.top = '0';
        content.style.overflow = 'visible';
      }
    }, ISOLATION_CSS, LAYOUT.ARTICLE_WIDTH, SELECTORS.CONTENT);
  }

  async removeIsolationStyle(): Promise<void> {
    await this.page.evaluate((contentSelector) => {
      const style = document.getElementById("__pdf-isolation-style__");
      if (style) style.remove();
      const content = document.querySelector(contentSelector) as HTMLElement;
      if (content) {
        content.style.width = '';
        content.style.minWidth = '';
        content.style.position = '';
        content.style.left = '';
        content.style.top = '';
        content.style.overflow = '';
      }
    }, SELECTORS.CONTENT).catch(() => null);
  }

  async generatePdf(outputPath: string): Promise<void> {
    const totalWidth = LAYOUT.ARTICLE_WIDTH + (LAYOUT.PDF_MARGIN_X * 2);
    await this.page.pdf({
      path: outputPath,
      width: `${totalWidth}px`,
      printBackground: true,
      margin: { 
        top: `${LAYOUT.PDF_MARGIN_Y}px`, 
        right: `${LAYOUT.PDF_MARGIN_X}px`, 
        bottom: `${LAYOUT.PDF_MARGIN_Y}px`, 
        left: `${LAYOUT.PDF_MARGIN_X}px` 
      },
    });
  }
}
