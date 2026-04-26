# PDF Scraper Project Context

This file serves as the memory and instruction set for the Gemini CLI agent to maintain continuity across sessions.

## 📋 Current Project State
The project is a specialized web scraper built with Puppeteer (Stealth) and Bun/TypeScript to export ByteByteGo courses into organized PDFs.

- **Main Script**: `src/index.ts`
- **Output Directories**: 
  - `./pdfs/`: Individual article PDFs organized by book/chapter.
  - `./pdfs_merged/`: Single, compiled PDF per book with covers and title pages.
- **Project Structure**:
  - `src/config/`: Centralized constants, timeouts, and delays (`constants.ts`).
  - `src/utils/`: File system (`fs.ts`) and CLI utility functions.
  - `src/core/`: Browser management and `PageHelper` (scrolling, PDF generation, isolation).
  - `src/services/`: `ScraperService` (orchestration, sidebar navigation, article processing).
  - `src/scripts/`: `merge.ts` (post-processing script to combine PDFs).
- **Features**:
  - **Sequential Processing**: Handles multiple courses sequentially using `TARGET_URLS`.
  - **Portable Profile**: Uses a local `.chrome-profile` folder within the project directory.
  - **Automated Browser Management**: 
    - Attempts to connect to an existing Chrome instance on port 9222.
    - Automatically launches a new instance with Stealth plugin if no connection is found.
  - **Stability & Resilience**:
    - **Centralized Config**: All magic numbers for timeouts, delays, and layout are now in `src/config/constants.ts`.
    - **Error Handling**: Article processing is wrapped in `try-catch` blocks to prevent crashes during long runs.
    - **Wait Logic**: Added stability delays before navigation and PDF generation.
    - **Scrolling**: Safety caps on `fullPageScroll` to prevent infinite loops.
  - **UI Refinement**: 
    - Injects CSS to isolate article content and hide non-essential elements.
    - Uses `visibility: hidden` for non-essential elements to maintain the page layout "skeleton."
  - **Resumption**: Skips files that already exist on disk.

## 🔗 Target Books
1. [Micro Frontends in Action](https://learning.oreilly.com/library/view/micro-frontends-in/9781617296871/OEBPS/Text/titlepage.xhtml)

## 🚀 How to Run
```bash
bun install  # Install dependencies
bun scrape   # Run the scraper (will auto-launch Chrome or connect to existing)
bun merge    # Merge the individual PDFs into full books
```
*Note: The browser will open automatically. Manual login is required once at the start. Follow the CLI prompts.*

## 📌 Next Steps / Todo
- [x] Refactor magic numbers into a centralized configuration file.
- [x] Fix title extraction to handle `<i>` and `<strong>` elements separately.
- [x] Resolve `ProtocolError` issues with better stability delays and error wrapping.
- [x] Perfect the PDF width and article isolation logic.
- [x] Create a robust merging script with cover injection and blank page removal.
- [ ] Monitor performance for long-running batches (7 books).
- [ ] Add a Table of Contents with clickable internal links to the merged PDFs.
