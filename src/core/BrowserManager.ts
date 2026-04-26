import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import { Browser, Page } from "puppeteer";
import { VIEWPORT_OPTIONS, BROWSER_OPTIONS } from "../config/constants";

// Initialize stealth plugin
puppeteer.use(StealthPlugin());

export class BrowserManager {
  private browser: Browser | null = null;
  private isConnected: boolean = false;

  async launch(): Promise<Browser> {
    try {
      // First attempt to connect to an existing browser (useful for manual login sessions)
      console.log("Attempting to connect to existing browser on http://localhost:9222...");
      this.browser = await (puppeteer as any).connect({
        browserURL: "http://localhost:9222",
        defaultViewport: null,
      });
      this.isConnected = true;
      console.log("Connected to existing browser.");
    } catch (error) {
      console.log("No existing browser found or port 9222 inaccessible. Launching new instance...");
      // Fallback to launching a new browser instance
      this.browser = await (puppeteer as any).launch({
        ...BROWSER_OPTIONS,
        defaultViewport: null,
      });
      this.isConnected = false;
    }

    if (!this.browser) throw new Error("Failed to start or connect to browser");
    return this.browser;
  }

  async createPage(): Promise<Page> {
    if (!this.browser) throw new Error("Browser not connected");
    const page = await this.browser.newPage();
    await page.setViewport(VIEWPORT_OPTIONS);
    return page;
  }

  async close(): Promise<void> {
    if (this.browser) {
      if (this.isConnected) {
        // Just disconnect if we attached to an existing process
        await (this.browser as any).disconnect();
      } else {
        // Close the browser if we launched it
        await this.browser.close();
      }
      this.browser = null;
    }
  }
}
