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
    await this.page.evaluate(async () => {
      await new Promise<void>((resolve) => {
        let totalHeight = 0;
        const distance = 400;
        const timer = setInterval(() => {
          const scrollHeight = document.body.scrollHeight;
          window.scrollBy(0, distance);
          totalHeight += distance;
          if (totalHeight >= scrollHeight) {
            clearInterval(timer);
            window.scrollTo(0, 0);
            resolve();
          }
        }, 100);
      });
    });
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
              setTimeout(resolve, 8000);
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
    }, ISOLATION_CSS);
  }

  async removeIsolationStyle(): Promise<void> {
    await this.page.evaluate(() => {
      const style = document.getElementById("__pdf-isolation-style__");
      if (style) style.remove();
    }).catch(() => null);
  }

  async generatePdf(outputPath: string): Promise<void> {
    await this.page.pdf({
      path: outputPath,
      format: "A4",
      printBackground: true,
      margin: { top: "20px", right: "20px", bottom: "20px", left: "20px" },
    });
  }
}
