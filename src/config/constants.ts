import * as path from "path";
import process from "process";

export const TARGET_URLS = [
  "https://bytebytego.com/courses/tech-resume/p0-c2-introduction",
  "https://bytebytego.com/courses/coding-patterns/two-pointers/introduction-to-two-pointers",
  "https://bytebytego.com/courses/system-design-interview/scale-from-zero-to-millions-of-users",
  "https://bytebytego.com/courses/object-oriented-design-interview/what-is-an-object-oriented-design-interview",
  "https://bytebytego.com/courses/machine-learning-system-design-interview/visual-search-system",
  "https://bytebytego.com/courses/mobile-system-design-interview/introduction",
  "https://bytebytego.com/courses/genai-system-design-interview/introduction-and-overview"
];

export const OUTPUT_DIR = "./pdfs";

export const CHROME_EXECUTABLE = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
export const USER_DATA_DIR = process.env.CHROME_USER_DATA_DIR ?? path.join(process.cwd(), ".chrome-profile");

export const BROWSER_OPTIONS = {
  headless: false,
  executablePath: CHROME_EXECUTABLE,
  userDataDir: USER_DATA_DIR,
  protocolTimeout: 300000, // 5 minutes
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-blink-features=AutomationControlled",
    "--start-maximized",
  ],
};

export const VIEWPORT_OPTIONS = { width: 1800, height: 1440 };

// Timeouts and Delays
export const TIMEOUTS = {
  GOTO: 60000,
  SELECTOR: 30000,
  URL_CHANGE: 10000,
  IMAGE_LOAD: 10000,
  PROTOCOL: 300000,
};

export const DELAYS = {
  INITIAL: 3000,
  CHAPTER_CLICK: 2000,
  STABILITY: 1000,
  PDF_PREPARATION: 3000,
  SCROLL_INTERVAL: 150,
};

// Layout and PDF Settings
export const LAYOUT = {
  ARTICLE_WIDTH: 1000,
  PDF_MARGIN_X: 80,
  PDF_MARGIN_Y: 40,
  SCROLL_DISTANCE: 400,
  SCROLL_SAFETY_CAP: 50000,
};

export const ISOLATION_CSS = `
  body * { visibility: hidden !important; }
  article, article * { visibility: visible !important; }
  article { 
    position: absolute !important; 
    top: 0 !important; 
    left: 0 !important; 
    width: ${LAYOUT.ARTICLE_WIDTH}px !important; 
    display: block !important;
    background: white !important;
  }
  [class*="style_tryBanner"],
  [class*="style_markCompleteWrap"] { 
    display: none !important;
  }
`;
