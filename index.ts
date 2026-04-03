import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";

// 1.2: Initialize Puppeteer with stealth plugin
puppeteer.use(StealthPlugin());

const TARGET_URL =
  "https://bytebytego.com/courses/coding-patterns/two-pointers/introduction-to-two-pointers";
const OUTPUT_DIR = "./pdfs";

function waitForEnter(prompt: string): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(prompt, () => {
      rl.close();
      resolve();
    });
  });
}

async function main() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  // 1.3: Configure browser launch options
  // Use real Chrome to bypass Cloudflare bot detection.
  // A dedicated profile dir avoids locking conflicts with your running Chrome
  // and persists your login session across runs.
  const chromeExecutable =
    process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
  const userDataDir =
    process.env.CHROME_USER_DATA_DIR ?? path.join(process.cwd(), ".chrome-profile");

  const browser = await puppeteer.launch({
    headless: false,
    executablePath: chromeExecutable,
    userDataDir: userDataDir,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-blink-features=AutomationControlled",
      "--start-maximized",
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });

  try {
    // 2.1: Navigate to the initial URL
    console.log(`Navigating to: ${TARGET_URL}`);
    await page.goto(TARGET_URL, { waitUntil: "networkidle2", timeout: 60000 });

    // 2.2: Manual pause for login
    console.log("\n--- Manual Login Required ---");
    console.log(
      "Please log in to your account in the browser window that just opened."
    );
    await waitForEnter(
      "Press ENTER here once you are logged in and the page has loaded...\n> "
    );

    // 2.3: Verify the user is logged in
    const isLoggedIn = await page.evaluate(() => {
      return (
        document.querySelector('[data-testid="user-avatar"]') !== null ||
        document.querySelector(".user-profile") !== null ||
        document.querySelector('[aria-label="Account"]') !== null ||
        document.querySelector("img[alt*=profile i]") !== null ||
        // Fall back: if menu items are visible, we're likely in an authenticated state
        document.querySelector('li[role="menuitem"]') !== null
      );
    });

    if (!isLoggedIn) {
      console.log(
        "Warning: Could not verify login status. Proceeding anyway..."
      );
    } else {
      console.log("Login verified. Starting scrape...");
    }

    // 3.1: Collect all menu items
    console.log("Collecting menu items...");
    await page.waitForSelector('li[role="menuitem"]', { timeout: 30000 });
    const initialCount = await page.$$eval(
      'li[role="menuitem"]',
      (els) => els.length
    );
    console.log(`Found ${initialCount} menu items.`);

    // 3.2: Loop through each menu item sequentially
    for (let i = 0; i < initialCount; i++) {
      console.log(`\nProcessing item ${i + 1}/${initialCount}...`);

      // Re-query each iteration to avoid stale element handles
      const menuItems = await page.$$('li[role="menuitem"]');
      if (i >= menuItems.length) {
        console.log("Menu item index out of range, stopping.");
        break;
      }

      await menuItems[i].click();

      // 3.3: Wait for article content to load and images to be fully loaded
      await page.waitForSelector("article", { timeout: 30000 });
      
      // Wait for images to load
      await page.evaluate(async () => {
        const images = Array.from(document.querySelectorAll("img"));
        await Promise.all(
          images.map((img) => {
            if (img.complete) return Promise.resolve();
            return new Promise((resolve) => {
              img.addEventListener("load", resolve);
              img.addEventListener("error", resolve);
            });
          })
        );
      });

      // Additional small delay for any lazy-loading or rendering
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // 4.1: Isolate the article by hiding all other elements
      await page.evaluate(() => {
        const existing = document.getElementById("__pdf-isolation-style__");
        if (existing) existing.remove();
        const style = document.createElement("style");
        style.id = "__pdf-isolation-style__";
        style.textContent = `
          body * { visibility: hidden !important; }
          article, article * { visibility: visible !important; }
          article { position: absolute !important; top: 0 !important; left: 0 !important; width: 100% !important; }
          article > :last-child { display: none !important; }
        `;
        document.head.appendChild(style);
      });

      // 4.2: Derive filename from last URL segment
      const currentUrl = page.url();
      const urlSegments = currentUrl.split("/").filter(Boolean);
      const lastSegment =
        urlSegments[urlSegments.length - 1] || `article-${i + 1}`;
      const filename = `${lastSegment}.pdf`;
      const outputPath = path.join(OUTPUT_DIR, filename);

      // 4.3: Export as PDF
      await page.pdf({
        path: outputPath,
        format: "A4",
        printBackground: true,
        margin: { top: "20px", right: "20px", bottom: "20px", left: "20px" },
      });
      console.log(`Saved: ${outputPath}`);

      // 4.4: Restore page state
      await page.evaluate(() => {
        const style = document.getElementById("__pdf-isolation-style__");
        if (style) style.remove();
      });
    }

    console.log("\nAll menu items processed!");
  } finally {
    // 5.1: Ensure browser closes properly
    await browser.close();
    console.log("Browser closed.");
  }
}

main().catch(console.error);
