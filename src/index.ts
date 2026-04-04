import { BrowserManager } from "./core/BrowserManager";
import { ScraperService } from "./services/ScraperService";

async function main() {
  const browserManager = new BrowserManager();
  
  try {
    await browserManager.launch();
    const page = await browserManager.createPage();
    
    const scraper = new ScraperService(page);
    await scraper.run();
    
    console.log("\nAll books and articles processed!");
  } catch (error) {
    console.error("An error occurred during execution:", error);
  } finally {
    await browserManager.close();
    console.log("Browser closed.");
  }
}

main().catch(console.error);
