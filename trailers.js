const { chromium } = require("playwright"); // importss the playwright and controls it i was just follwing a guy's git repo
const fs = require("fs"); // For saving scraped trailers            //but he was using a differing thing it was cheerio and axios
                                                                //from then on watched multivple ytvids and reddits a
// converts the value to string and remvoes symbols
function moneyToNumber(s) {
  if (!s) return null;
  const digits = String(s).replace(/[^\d]/g, "");
  return digits ? Number(digits) : null;
}

// Starting page
let currPage = "https://haulnationtrailers.com/inventory/";

// Stop switch: set this to true anytime to stop
let stopScraping = false;

// main scraper function
async function scrapeTrailers() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(30000);
  page.setDefaultTimeout(15000);

  const trailers = []; // All scraped trailers
  let pageCount = 0;   // Current page
  let totalCount = 0;  // Total trailers scraped

  try {
    while (currPage) {

      // made a kind of a switch so that my pc wont go lagging and stuff
      if (stopScraping) {
        console.log("Time's up, scraping is now over.");
        break; // exit the loop cause my pc couldnt handle heavy workloads
      }

      pageCount++; //increases the page counter
      console.log(`\nChecking inventory ${pageCount}: ${currPage}`);//shows u what is being visited currently and being scraped
      await page.goto(currPage, { waitUntil: "networkidle" });

      // Wait for  each trailer cards to finish loading
      await page.waitForSelector('.car-item', { timeout: 10000 });//waits for each trailer listing to show up

      // Scroll to bottom to trigger lazy-loading
      await page.evaluate(async () => { // runs the code inside the browser
        const distance = 2000; //scroll distance basically
        const delay = 100; //time for each scrolls
        while (document.scrollingElement.scrollTop + window.innerHeight < document.scrollingElement.scrollHeight) {
          document.scrollingElement.scrollBy(0, distance);
          await new Promise(r => setTimeout(r, delay)); //pasues so that it would load more
        }
      });

      // get trailer info
      const pageTrailers = await page.evaluate(() => { //starts collecting the data
        return Array.from(document.querySelectorAll('.car-item')).map(card => { //looks for the trailers and then turn them into array
          const nameTrailerTag = card.querySelector('.car-content a');
          const priceTag = card.querySelector('.car-content bdi.new-price');


          const details = null; // in this obj where the specs will be stores
          const attrList = card.querySelectorAll('ul.car-attributes li'); //get all of the rows
          attrList.forEach(li => { //loops through all that attributes
            const key = li.querySelector('span')?.innerText || "";
            const value = li.querySelector('strong')?.innerText || "";
            if (key && value) {
              const removeSpaces = key.replace(/:/g, "").trim(); 
              details[removeSpaces] = value.trim(); //stores this into object
            }
          });
          const stockNumber = ""; //get ths stock no attri

          return {
            name: nameTrailerTag?.innerText.trim() || "",
            price: priceTag ? parseInt(priceTag.innerText.replace(/[^\d]/g, '')) || null : null, // makes sure that its all number
            link: nameTrailerTag ? (nameTrailerTag.href.startsWith("https")) ? nameTrailerTag.href : `https://haulnationtrailers.com${nameTrailerTag.getAttribute('href')}` : "", //add here to for the stock
            stockNumber,
            details:null
          };
        });
      });

      trailers.push(...pageTrailers);// adds them into the new file we are saving
      totalCount += pageTrailers.length;//global total

      // open each trailer page and get the stock number
      for (const trailer of pageTrailers) {
        if (!trailer.link) continue; //if no link then go next basically

        try {
          console.log(`   Getting stock for this trailer: ${trailer.name}`); //shows it just in case it doesnt work

          await page.goto(trailer.link, { waitUntil: "networkidle" });

          const stock = await page
            .locator('.car_stock_number strong') // the element that holds the value of that specific class
            .first()//gets the one that matches what we are looking for the specifif trailer
            .innerText() //gets the text
            .catch(() => ""); 

          trailer.stockNumber = stock.trim();

          console.log(`     Stock: ${trailer.stockNumber}`);
        } catch { // since we are using this
          console.log("      Stock not found"); // shows even if there is nothing so that we know and the scraper keeps going still
          trailer.stockNumber = "";
        }
        await page.goto(currPage, {waitUntil:"networkidle"}); // goes back to inventory
      }

      console.log(`Scraped ${pageTrailers.length} trailers on page ${pageCount}`);
      console.log(`Total numbers of trailers scraped: ${totalCount}`);

      // Find next page
      const nextPage = await page.evaluate((currPageUrl) => {
        const links = Array.from(document.querySelectorAll('ul.pagination a.page-numbers'));
        const currentPageNum = parseInt(currPageUrl.split('paged=')[1] || '1');

        for (const link of links) { // checks each button
          const pageNum = parseInt(link.innerText.trim());
          if (pageNum > currentPageNum) {
            return link.href;
          }
        }
        return null;//done if no more
      }, currPage);

      if (nextPage) {
        currPage = nextPage;
        console.log("Flipping the page to the next one...");
      } else {
        currPage = null;
      }
    }

  } catch (err) {
    console.log("Something went wrong:", err); //console the error if the crash happens
  } finally {
    // Always save whatever was done even if stopped
    fs.writeFileSync("trailers_raw.json", JSON.stringify(trailers, null, 2), "utf-8");
    console.log(`\nScraping paused. ${trailers.length} trailers saved to trailers_raw.json`);
    
    await browser.close(); // Close the browser safely
  }
}

// Start the scraper
scrapeTrailers();

// Stop scraping after 10 seconds but can change if u want more
setTimeout(() => {
  stopScraping = true;
}, 10000);
