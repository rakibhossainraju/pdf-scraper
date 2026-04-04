import * as fs from 'fs';
import * as path from 'path';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import sharp from 'sharp';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse');

const PDFS_DIR = './pdfs';
const COVERS_DIR = path.join(PDFS_DIR, 'covers');
const OUTPUT_DIR = './pdfs_merged';

// Helper to check if a page is empty (contains no text)
async function isPageEmpty(pdfBuffer: Buffer): Promise<boolean> {
  try {
    const data = await pdfParse(pdfBuffer);
    const isEmpty = !data.text || data.text.trim().length === 0;
    return isEmpty;
  } catch (error) {
    console.error("Error parsing PDF page for text:", error);
    return false; // Safely keep page if parsing fails
  }
}

// Convert string to kebab-case
function toKebabCase(str: string): string {
  return str
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase();
}

// Ensure output directory exists
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

async function main() {
  const items = fs.readdirSync(PDFS_DIR, { withFileTypes: true });
  const bookDirs = items.filter(item => item.isDirectory() && item.name !== 'covers');

  for (const bookDir of bookDirs) {
    const bookName = bookDir.name;
    console.log(`\n============================================================`);
    console.log(`Merging Book: ${bookName}`);
    console.log(`============================================================`);

    const finalPdf = await PDFDocument.create();
    const font = await finalPdf.embedFont(StandardFonts.HelveticaBold);

    // 1. Add Cover
    const coverName = `${toKebabCase(bookName)}.webp`;
    const coverPath = path.join(COVERS_DIR, coverName);

    if (fs.existsSync(coverPath)) {
      console.log(`Adding cover: ${coverName}`);
      const pngBuffer = await sharp(coverPath).png().toBuffer();
      const coverImage = await finalPdf.embedPng(pngBuffer);
      
      const page = finalPdf.addPage([1040, 1471]); // Using our layout width
      const { width, height } = page.getSize();
      
      // Draw cover to fill the page proportionally
      page.drawImage(coverImage, {
        x: 0,
        y: 0,
        width: width,
        height: height,
      });
    } else {
      console.warn(`Warning: Cover not found at ${coverPath}`);
    }

    const bookPath = path.join(PDFS_DIR, bookName);
    const bookContents = fs.readdirSync(bookPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));

    // Determine if flat or nested
    const hasSubdirectories = bookContents.some(item => item.isDirectory());

    if (hasSubdirectories) {
      // Nested Structure
      for (const chapterDir of bookContents) {
        if (!chapterDir.isDirectory()) continue;

        const chapterName = chapterDir.name.replace(/^\d+\s*-\s*/, '');
        console.log(`\n--- Chapter: ${chapterName} ---`);

        addTitlePage(finalPdf, chapterName, font);

        const chapterPath = path.join(bookPath, chapterDir.name);
        const articles = fs.readdirSync(chapterPath).filter(f => f.endsWith('.pdf')).sort();

        for (const articleFile of articles) {
          await processArticle(path.join(chapterPath, articleFile), finalPdf);
        }
      }
    } else {
      // Flat Structure
      const articles = bookContents.filter(f => f.isFile() && f.name.endsWith('.pdf')).sort((a, b) => a.name.localeCompare(b.name));
      
      for (const articleFile of articles) {
        const articleName = articleFile.name.replace(/^\d+\s*-\s*/, '').replace(/\.pdf$/, '');
        console.log(`\n--- Article: ${articleName} ---`);
        
        addTitlePage(finalPdf, articleName, font);
        
        await processArticle(path.join(bookPath, articleFile.name), finalPdf);
      }
    }

    const outputPath = path.join(OUTPUT_DIR, `${bookName} - Full.pdf`);
    const pdfBytes = await finalPdf.save();
    fs.writeFileSync(outputPath, pdfBytes);
    console.log(`\nSaved Final PDF: ${outputPath}`);
  }
}

function addTitlePage(doc: PDFDocument, title: string, font: any) {
  const page = doc.addPage([1040, 1471]);
  const { width, height } = page.getSize();
  const fontSize = 36;
  const textWidth = font.widthOfTextAtSize(title, fontSize);
  
  // Basic wrapping logic if title is too long
  if (textWidth > width - 100) {
    const words = title.split(' ');
    let line1 = '';
    let line2 = '';
    for (const word of words) {
        if (font.widthOfTextAtSize(line1 + ' ' + word, fontSize) < width - 100) {
            line1 += (line1 ? ' ' : '') + word;
        } else {
            line2 += (line2 ? ' ' : '') + word;
        }
    }
    
    page.drawText(line1, {
      x: (width - font.widthOfTextAtSize(line1, fontSize)) / 2,
      y: height / 2 + 20,
      size: fontSize,
      font: font,
      color: rgb(0, 0, 0),
    });
    
    page.drawText(line2, {
      x: (width - font.widthOfTextAtSize(line2, fontSize)) / 2,
      y: height / 2 - 30,
      size: fontSize,
      font: font,
      color: rgb(0, 0, 0),
    });

  } else {
    page.drawText(title, {
      x: (width - textWidth) / 2,
      y: height / 2,
      size: fontSize,
      font: font,
      color: rgb(0, 0, 0),
    });
  }
}

async function processArticle(articlePath: string, finalPdf: PDFDocument) {
  console.log(`  Processing: ${path.basename(articlePath)}`);
  const articleBuffer = fs.readFileSync(articlePath);
  
  const articleDoc = await PDFDocument.load(articleBuffer);
  const pageCount = articleDoc.getPageCount();
  
  for (let i = 0; i < pageCount; i++) {
    // Isolate the page to check for emptiness
    const tempDoc = await PDFDocument.create();
    const [copiedPage] = await tempDoc.copyPages(articleDoc, [i]);
    tempDoc.addPage(copiedPage);
    const tempBytes = await tempDoc.save();
    
    const isEmpty = await isPageEmpty(Buffer.from(tempBytes));
    
    if (!isEmpty) {
       const [finalCopiedPage] = await finalPdf.copyPages(articleDoc, [i]);
       finalPdf.addPage(finalCopiedPage);
    } else {
       console.log(`    Skipping blank page ${i + 1}`);
    }
  }
}

main().catch(console.error);