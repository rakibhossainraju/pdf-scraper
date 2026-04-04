import { Page } from "puppeteer";
import { ISOLATION_CSS } from "../config/constants";

export class PageHelper {
  constructor(private page: Page) {}

  async selectJavaScriptTabs(): Promise<void> {
    await this.page.evaluate(() => {
      const jsTabs = Array.from(document.querySelectorAll(".ant-tabs div.ant-tabs-tab[data-node-key='1']"));
      jsTabs.forEach(tab => (tab as HTMLElement).click());
    });
  }

  async fullPageScroll(): Promise<void> {
    try {
      await this.page.evaluate(async () => {
        await new Promise<void>((resolve) => {
          let totalHeight = 0;
          const distance = 400;
          const timer = setInterval(() => {
            const scrollHeight = document.body.scrollHeight;
            window.scrollBy(0, distance);
            totalHeight += distance;
            if (totalHeight >= scrollHeight || totalHeight > 50000) { // Safety cap
              clearInterval(timer);
              window.scrollTo(0, 0);
              resolve();
            }
          }, 150);
        });
      });
    } catch (e) {
      console.warn("Full page scroll interrupted or failed:", e);
    }
  }

  async waitForImages(): Promise<void> {
    try {
      await this.page.evaluate(async () => {
        const images = Array.from(document.querySelectorAll("img"));
        await Promise.all(
          images.map((img) => {
            if (img.complete) return Promise.resolve();
            return new Promise((resolve) => {
              img.addEventListener("load", resolve);
              img.addEventListener("error", resolve);
              setTimeout(resolve, 5000);
            });
          })
        );
      });
    } catch (e) {
      console.warn("Error waiting for images:", e);
    }
  }

  async applyIsolationStyle(): Promise<void> {
    await this.page.evaluate((css) => {
      const existing = document.getElementById("__pdf-isolation-style__");
      if (existing) existing.remove();
      const style = document.createElement("style");
      style.id = "__pdf-isolation-style__";
      style.textContent = css;
      document.head.appendChild(style);
      
      const article = document.querySelector('article');
      if (article) {
        article.style.width = '1000px';
        article.style.minWidth = '1000px';
        article.style.position = 'absolute';
        article.style.left = '0';
        article.style.top = '0';
        article.style.overflow = 'visible';
      }
    }, ISOLATION_CSS);
  }

  async removeIsolationStyle(): Promise<void> {
    await this.page.evaluate(() => {
      const style = document.getElementById("__pdf-isolation-style__");
      if (style) style.remove();
      const article = document.querySelector('article');
      if (article) {
        article.style.width = '';
        article.style.minWidth = '';
        article.style.position = '';
        article.style.left = '';
        article.style.top = '';
        article.style.overflow = '';
      }
    }).catch(() => null);
  }

  async generatePdf(outputPath: string): Promise<void> {
    const spacingX = '80px';
    const spacingY = '40px';
    await this.page.pdf({
      path: outputPath,
      width: "1040px", // 1000px article + 20px margin * 2
      printBackground: true,
      margin: { top: spacingY, right: spacingX, bottom: spacingY, left: spacingX },
    });
  }
}
