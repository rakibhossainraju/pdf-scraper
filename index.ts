import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";

// 1.2: Initialize Puppeteer with stealth plugin
puppeteer.use(StealthPlugin());

const TARGET_URLS = [
  "https://bytebytego.com/courses/tech-resume/p0-c2-introduction",
  "https://bytebytego.com/courses/coding-patterns/two-pointers/introduction-to-two-pointers",
  "https://bytebytego.com/courses/system-design-interview/scale-from-zero-to-millions-of-users",
  "https://bytebytego.com/courses/object-oriented-design-interview/what-is-an-object-oriented-design-interview",
  "https://bytebytego.com/courses/machine-learning-system-design-interview/visual-search-system",
  "https://bytebytego.com/courses/mobile-system-design-interview/introduction",
  "https://bytebytego.com/courses/genai-system-design-interview/introduction-and-overview"
];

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

  const chromeExecutable =
    process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
  const userDataDir =
    process.env.CHROME_USER_DATA_DIR ?? path.join(process.cwd(), ".chrome-profile");

  const browser = await puppeteer.launch({
    headless: false,
    executablePath: chromeExecutable,
    userDataDir: userDataDir,
    protocolTimeout: 300000, // 5 minutes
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
    for (let courseIndex = 0; courseIndex < TARGET_URLS.length; courseIndex++) {
      const url = TARGET_URLS[courseIndex];
      console.log(`\n============================================================`);
      console.log(`Processing Book ${courseIndex + 1}/${TARGET_URLS.length}: ${url}`);
      console.log(`============================================================`);
      
      await page.goto(url, { waitUntil: "networkidle2", timeout: 60000 });

      if (courseIndex === 0) {
        console.log("\n--- Manual Login Required ---");
        console.log("Please log in to your account in the browser window.");
        await waitForEnter("Press ENTER here once you are logged in and the page has loaded...\n> ");
      } else {
        // Extra wait for subsequent pages
        await new Promise(resolve => setTimeout(resolve, 3000));
      }

      // Wait for sidebar and book title
      await page.waitForSelector('.ant-layout-sider-children h2', { timeout: 30000 }).catch(() => null);

      // Extract Book Title
      const bookTitle = await page.evaluate(() => {
        const h2 = document.querySelector<HTMLHeadingElement>('.ant-layout-sider-children h2');
        return h2 ? h2.innerText.trim() : "Untitled Book";
      });
      
      const bookFolderName = sanitizeFilename(bookTitle);
      const bookPath = path.join(OUTPUT_DIR, bookFolderName);
      if (!fs.existsSync(bookPath)) {
        fs.mkdirSync(bookPath, { recursive: true });
      }

      console.log(`Book Title: ${bookTitle}`);

      // Detect if sidebar is nested (has expandable chapters) or flat
      const sidebarType = await page.evaluate(() => {
        const expandables = document.querySelectorAll('div[role="menuitem"][aria-expanded]');
        return expandables.length > 0 ? "nested" : "flat";
      });

      console.log(`Sidebar type: ${sidebarType}`);

      if (sidebarType === "nested") {
        // IDENTIFY CHAPTERS (Expandable DIVs)
        console.log("Identifying nested chapters...");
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

        console.log(`Found ${chapters.length} nested chapters.`);

        for (let i = 0; i < chapters.length; i++) {
          const chapter = chapters[i];
          const chapterFolderName = sanitizeFilename(chapter.title);
          const chapterPath = path.join(bookPath, chapterFolderName);

          if (!fs.existsSync(chapterPath)) {
            fs.mkdirSync(chapterPath, { recursive: true });
          }

          console.log(`\n--- Chapter ${i + 1}/${chapters.length}: ${chapter.title} ---`);

          const chapterHandles = await page.$$('div[role="menuitem"][aria-expanded]');
          const chapterHandle = chapterHandles[i];
          if (chapterHandle) {
            const isExpanded = await page.evaluate(el => el.getAttribute('aria-expanded') === 'true', chapterHandle);
            if (!isExpanded) {
              await page.evaluate(el => el.scrollIntoView({ block: 'center' }), chapterHandle);
              await chapterHandle.click().catch(() => null);
              await new Promise(resolve => setTimeout(resolve, 2000));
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
            await processArticle(page, i, j, articles[j], chapterPath, "nested");
          }
        }
      } else {
        // FLAT SIDEBAR (Tech Resume, System Design, etc.)
        console.log("Processing flat sidebar articles...");
        const articles = await page.evaluate(() => {
          const articleEls = Array.from(document.querySelectorAll('li[role="menuitem"]'));
          return articleEls.map((el, artIndex) => ({
            artIndex,
            title: el.innerText.trim()
          }));
        });

        console.log(`Found ${articles.length} articles.`);
        const chapterPath = path.join(bookPath, "Contents");
        if (!fs.existsSync(chapterPath)) {
          fs.mkdirSync(chapterPath, { recursive: true });
        }

        for (let j = 0; j < articles.length; j++) {
          await processArticle(page, -1, j, articles[j], chapterPath, "flat");
        }
      }
    }
    console.log("\nAll books and articles processed!");
  } finally {
    await browser.close();
    console.log("Browser closed.");
  }
}

async function processArticle(page: any, chapterIndex: number, artIndex: number, articleInfo: any, chapterPath: string, type: "nested" | "flat") {
  const filename = sanitizeFilename(articleInfo.title) + ".pdf";
  const outputPath = path.join(chapterPath, filename);
  
  if (fs.existsSync(outputPath)) {
    console.log(`  Skipping (exists): ${articleInfo.title}`);
    return;
  }

  console.log(`  Processing article ${artIndex + 1}: ${articleInfo.title}...`);
  const oldUrl = page.url();

  // Click the article
  await page.evaluate((cIdx, aIdx, sidebarType) => {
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
    }
  }, chapterIndex, artIndex, type);

  // Wait for article content to load
  try {
    await page.waitForFunction((old) => window.location.href !== old, { timeout: 8000 }, oldUrl);
  } catch (e) {}

  await page.waitForSelector("article", { timeout: 30000 }).catch(() => null);

  // Select JavaScript Tabs
  await page.evaluate(() => {
    const jsTabs = Array.from(document.querySelectorAll(".ant-tabs div.ant-tabs-tab[data-node-key='1']"));
    jsTabs.forEach(tab => (tab as HTMLElement).click());
  });

  // Full page scroll for lazy loading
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
  } catch (e) {}

  await new Promise((resolve) => setTimeout(resolve, 3000));

  // Isolate article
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

main().catch(console.error);
