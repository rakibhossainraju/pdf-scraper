import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import { Browser, Page } from "puppeteer";
import { VIEWPORT_OPTIONS, BROWSER_OPTIONS, CHROME_EXECUTABLE, USER_DATA_DIR } from "../config/constants";
import { spawn, ChildProcess } from "child_process";

// Initialize stealth plugin
puppeteer.use(StealthPlugin());

export class BrowserManager {
  private browser: Browser | null = null;
  private chromeProcess: ChildProcess | null = null;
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
      console.log("No existing browser found on port 9222. Spawning manual instance...");
      
      // Manually spawn chrome to bypass strict automation detection
      this.chromeProcess = spawn(CHROME_EXECUTABLE, [
        "--remote-debugging-port=9222",
        `--user-data-dir=${USER_DATA_DIR}`,
        "--no-first-run",
        "--no-default-browser-check"
      ], {
        detached: true,
        stdio: "ignore"
      });

      this.chromeProcess.unref();

      // Wait for chrome to initialize
      await new Promise(resolve => setTimeout(resolve, 3000));

      this.browser = await (puppeteer as any).connect({
        browserURL: "http://localhost:9222",
        defaultViewport: null,
      });
      this.isConnected = true;
      console.log("Manually spawned and connected to Chrome.");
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
        await (this.browser as any).disconnect();
      } else {
        await this.browser.close();
      }
      this.browser = null;
    }

    if (this.chromeProcess && this.chromeProcess.pid) {
      console.log(`Killing spawned Chrome process (PID: ${this.chromeProcess.pid})...`);
      process.kill(-this.chromeProcess.pid); // Kill process group
      this.chromeProcess = null;
    }
  }
}
