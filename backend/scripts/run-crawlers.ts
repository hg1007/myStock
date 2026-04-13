import { runHotStocksCrawler } from "../src/crawlers/hotStocksCrawler";
import { runIposCrawler } from "../src/crawlers/iposCrawler";
import { runMarketOverviewCrawler } from "../src/crawlers/marketOverviewCrawler";

async function main() {
  await runHotStocksCrawler();
  console.log("hot-stocks crawler done");
  await runIposCrawler();
  console.log("ipos crawler done");
  await runMarketOverviewCrawler();
  console.log("market-overview crawler done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
