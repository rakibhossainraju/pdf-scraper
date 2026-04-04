import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import { Browser, Page } from "puppeteer";
import { BROWSER_OPTIONS, VIEWPORT_OPTIONS } from "../config/constants";

puppeteer.use(StealthPlugin());

export class BrowserManager {
  private browser: Browser | null = null;

  async launch(): Promise<Browser> {
    this.browser = await (puppeteer as any).launch(BROWSER_OPTIONS);
    if (!this.browser) throw new Error("Failed to launch browser");
    return this.browser;
  }

  async createPage(): Promise<Page> {
    if (!this.browser) throw new Error("Browser not launched");
    const page = await this.browser.newPage();
    await page.setViewport(VIEWPORT_OPTIONS);
    return page;
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
