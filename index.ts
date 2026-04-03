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

function sanitizeFilename(name: string): string {
  return name.replace(/[/\\?%*:|"<>]/g, "-").trim();
}

async function main() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  // 1.3: Configure browser launch options
  const chromeExecutable =
    process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
  const userDataDir =
    process.env.CHROME_USER_DATA_DIR ?? path.join(process.cwd(), ".chrome-profile");

  const browser = await puppeteer.launch({
    headless: false,
    executablePath: chromeExecutable,
    userDataDir: userDataDir,
    protocolTimeout: 120000, // Increase timeout to 2 minutes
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
        document.querySelector('div[role="menuitem"][aria-expanded]') !== null
      );
    });

    if (!isLoggedIn) {
      console.log(
        "Warning: Could not verify login status. Proceeding anyway..."
      );
    } else {
      console.log("Login verified. Starting scrape...");
    }

    // 3.1: Get all chapters
    console.log("Identifying chapters...");
    const chapters = await page.evaluate(() => {
      const chapterEls = Array.from(document.querySelectorAll('div[role="menuitem"][aria-expanded]'));
      return chapterEls.map((el, index) => {
        const num = el.querySelector('i')?.innerText || "";
        const name = el.querySelector('strong')?.innerText || el.innerText;
        return {
          index,
          title: `${num} ${name}`.trim(),
          isExpanded: el.getAttribute('aria-expanded') === 'true'
        };
      });
    });

    console.log(`Found ${chapters.length} chapters.`);

    // 3.2: Iterate through chapters
    for (let i = 0; i < chapters.length; i++) {
      const chapter = chapters[i];
      const chapterFolderName = sanitizeFilename(chapter.title);
      const chapterPath = path.join(OUTPUT_DIR, chapterFolderName);

      if (!fs.existsSync(chapterPath)) {
        fs.mkdirSync(chapterPath, { recursive: true });
      }

      console.log(`\n--- Chapter ${i + 1}/${chapters.length}: ${chapter.title} ---`);

      // Click chapter to expand if needed
      const chapterHandles = await page.$$('div[role="menuitem"][aria-expanded]');
      const chapterHandle = chapterHandles[i];
      if (chapterHandle) {
        const isExpanded = await page.evaluate(el => el.getAttribute('aria-expanded') === 'true', chapterHandle);
        if (!isExpanded) {
          await page.evaluate(el => el.scrollIntoView({ block: 'center' }), chapterHandle);
          await chapterHandle.click().catch(e => console.log(`      Error clicking chapter: ${e.message}`));
          await new Promise(resolve => setTimeout(resolve, 1500));
        }
      }

      // Get articles for this chapter
      const articles = await page.evaluate((chapterIndex) => {
        const chapterEls = Array.from(document.querySelectorAll('div[role="menuitem"][aria-expanded]'));
        const chapterEl = chapterEls[chapterIndex];
        
        let menuUl = chapterEl?.parentElement?.querySelector('ul[role="menu"]');
        if (!menuUl) {
           let next = chapterEl?.parentElement?.nextElementSibling;
           while (next && next.tagName !== 'UL') next = next.nextElementSibling;
           if (next?.getAttribute('role') === 'menu') menuUl = next;
        }

        if (!menuUl) return [];

        const articleEls = Array.from(menuUl.querySelectorAll('li[role="menuitem"]'));
        return articleEls.map((el, artIndex) => ({
          artIndex,
          title: el.innerText.trim()
        }));
      }, i);

      console.log(`Found ${articles.length} articles in this chapter.`);

      for (let j = 0; j < articles.length; j++) {
        const articleInfo = articles[j];
        console.log(`  Processing article ${j + 1}/${articles.length}: ${articleInfo.title}...`);

        const oldUrl = page.url();

        // Click the article
        await page.evaluate((chapterIndex, artIndex) => {
          const chapterEls = Array.from(document.querySelectorAll('div[role="menuitem"][aria-expanded]'));
          const chapterEl = chapterEls[chapterIndex];
          let menuUl = chapterEl?.parentElement?.querySelector('ul[role="menu"]');
          if (!menuUl) {
             let next = chapterEl?.parentElement?.nextElementSibling;
             while (next && next.tagName !== 'UL') next = next.nextElementSibling;
             if (next?.getAttribute('role') === 'menu') menuUl = next;
          }
          
          if (menuUl) {
            const articleEls = Array.from(menuUl.querySelectorAll('li[role="menuitem"]'));
            const artEl = articleEls[artIndex] as HTMLElement;
            if (artEl) {
              artEl.scrollIntoView({ block: 'center' });
              artEl.click();
            }
          }
        }, i, j);

        // 3.3: Wait for navigation or content update
        try {
            await page.waitForFunction((old) => window.location.href !== old, { timeout: 5000 }, oldUrl);
        } catch (e) {}

        await page.waitForSelector("article", { timeout: 30000 }).catch(() => null);

        // --- NEW REFINEMENTS START ---
        
        // 1. Select JavaScript Tabs
        await page.evaluate(() => {
          const jsTabs = Array.from(document.querySelectorAll(".ant-tabs div.ant-tabs-tab[data-node-key='1']"));
          jsTabs.forEach(tab => (tab as HTMLElement).click());
        });

        // 2. Full page scroll for lazy loading
        await page.evaluate(async () => {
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

        // --- NEW REFINEMENTS END ---
        
        // Wait for images to load
        try {
            await page.evaluate(async () => {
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
            console.log("    Warning: Error waiting for images, proceeding anyway.");
        }

        await new Promise((resolve) => setTimeout(resolve, 3000));

        // 4.1: Isolate the article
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
            [class*="style_tryBanner"] { display: none !important; }
          `;
          document.head.appendChild(style);
        });

        const filename = sanitizeFilename(articleInfo.title) + ".pdf";
        const outputPath = path.join(chapterPath, filename);

        await page.pdf({
          path: outputPath,
          format: "A4",
          printBackground: true,
          margin: { top: "20px", right: "20px", bottom: "20px", left: "20px" },
        });
        console.log(`    Saved: ${outputPath}`);

        await page.evaluate(() => {
          const style = document.getElementById("__pdf-isolation-style__");
          if (style) style.remove();
        }).catch(() => null);
      }
    }

    console.log("\nAll chapters and articles processed!");
  } finally {
    await browser.close();
    console.log("Browser closed.");
  }
}

main().catch(console.error);
