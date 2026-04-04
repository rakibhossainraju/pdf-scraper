# PDF Scraper Project Context

This file serves as the memory and instruction set for the Gemini CLI agent to maintain continuity across sessions.

## 📋 Current Project State
The project is a specialized web scraper built with Puppeteer (Stealth) and Bun/TypeScript to export ByteByteGo courses into organized PDFs.

- **Main Script**: `src/index.ts`
- **Output Directory**: `./pdfs/`
- **Project Structure**:
  - `src/config/`: Configuration constants and browser options.
  - `src/utils/`: File system and CLI utility functions.
  - `src/core/`: Browser and Page management logic.
  - `src/services/`: Scraper orchestration and article processing.
- **Features**:
  - Handles **7 different books** sequentially.
  - **Login Persistence**: Uses a local Chrome profile (`.chrome-profile`) to maintain authentication.
  - **Robust Ordering System**:
    - **Books**: Stored in folders named after the book title (e.g., `Tech Resume`).
    - **Chapters**: Prefixed with `01 - `, `02 - `, etc. within the book folder.
    - **Articles**: 
      - In **nested** courses: Prefixed with `01 - ` within their chapter folder.
      - In **flat** courses: Prefixed with `01 - ` and stored directly in the book folder (no `Contents` subfolder).
  - **Improved Title Extraction**: Robustly handles both "Flat" and "Nested" sidebars, cleaning up potential duplicate numbering in titles.
  - **UI Refinement**: Injects CSS to hide the "Mark as Complete" button and the "Try it yourself" banner.
  - **Content Selection**: Automatically clicks the **JavaScript tab** in code implementation blocks.
  - **Lazy Loading**: Performs a full-page gradual scroll to trigger image loading before export.
  - **Resumption**: Automatically skips files that already exist on disk.

## 🔗 Target Books
1. [Tech Resume](https://bytebytego.com/courses/tech-resume/p0-c2-introduction)
2. [Coding Patterns](https://bytebytego.com/courses/coding-patterns/two-pointers/introduction-to-two-pointers)
3. [System Design Interview](https://bytebytego.com/courses/system-design-interview/scale-from-zero-to-millions-of-users)
4. [OOD Interview](https://bytebytego.com/courses/object-oriented-design-interview/what-is-an-object-oriented-design-interview)
5. [ML System Design](https://bytebytego.com/courses/machine-learning-system-design-interview/visual-search-system)
6. [Mobile System Design](https://bytebytego.com/courses/mobile-system-design-interview/introduction)
7. [GenAI System Design](https://bytebytego.com/courses/genai-system-design-interview/introduction-and-overview)

## 🛠 Technical Details
- **Isolation CSS**: 
  ```css
  body * { visibility: hidden !important; }
  article, article * { visibility: visible !important; }
  article { position: absolute !important; top: 0 !important; left: 0 !important; width: 100% !important; }
  article > :last-child { display: none !important; } /* Hide Mark as Complete */
  [class*="style_tryBanner"] { display: none !important; } /* Hide Try it Yourself */
  ```
- **Selectors**:
  - Book Title: `.ant-layout-sider-children h2`
  - Nested Chapters: `div[role="menuitem"][aria-expanded]`
  - Articles/Items: `li[role="menuitem"]`
  - JS Tab: `.ant-tabs div.ant-tabs-tab[data-node-key='1']`

## 🚀 How to Run
```bash
yarn dev
```
*Note: Manual interaction is required once at the start to ensure the user is logged in.*

## 📌 Next Steps / Todo
- [ ] Monitor for `ProtocolError` during long runs; current mitigations include `scrollIntoView` and increased `protocolTimeout`.
- [ ] Potentially add a "Table of Contents" generator that merges individual PDFs.
