import * as path from "path";
import process from "process";

export const TARGET_URLS = [
  {
    name: "Domain-Driven Design Distilled",
    url: "https://learning.oreilly.com/library/view/domain-driven-design-distilled/9780134434964/pref00.html",
  },
  {
    name: "Implementing Domain-Driven Design",
    url: "https://learning.oreilly.com/library/view/implementing-domain-driven-design/9780133039900/title.html",
  },
  {
    name: "What Is Domain-Driven Design?",
    url: "https://learning.oreilly.com/library/view/what-is-domain-driven/9781492057802/preface01.html"
  },
  {
    name: "Domain Modeling Made Functional",
    url: "https://learning.oreilly.com/library/view/domain-modeling-made/9781680505481/f_0004.xhtml"
  }
];

export const OUTPUT_DIR = "./pdfs";

export const CHROME_EXECUTABLE = process.env.CHROME_PATH || "/usr/bin/google-chrome";
export const USER_DATA_DIR = "./.chrome-profile";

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
    "--disable-infobars",
    "--window-position=0,0",
    "--ignore-certificate-errors",
    "--ignore-certificate-errors-spki-list",
    "--user-agent=Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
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

export const SELECTORS = {
  BOOK_TITLE: "h1.orm-Title-root", // Guessed O'Reilly book title selector
  NAV_BAR: "aside section div[tabindex='-1']>:last-child>:first-child",
  NAV_LINK: "a.orm-Link-root",
  CONTENT: "article section[data-testid='contentViewer']",
};

export const ISOLATION_CSS = `
  body * { visibility: hidden !important; }
  ${SELECTORS.CONTENT}, ${SELECTORS.CONTENT} * { visibility: visible !important; }
  ${SELECTORS.CONTENT} { 
    position: absolute !important; 
    top: 0 !important; 
    left: 0 !important; 
    width: ${LAYOUT.ARTICLE_WIDTH}px !important; 
    display: block !important;
    background: white !important;
  }
`;
