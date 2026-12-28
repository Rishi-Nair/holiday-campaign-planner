# Holiday campaign planner

**Plan a Christmas marketing campaign in a minute: key dates, a weekly budget that follows when people buy, and an email calendar you can export.**

Open the page, type a budget and a start date, and it builds:

- **A weekly budget** that follows the shape of seasonal demand, with a hover tooltip on every week and a table view.
- **A campaign calendar** with Black Friday, Cyber Monday, your last order dates, and eleven suggested email and social sends with starter subject lines.
- **Exports**: a `.ics` file that opens in Google Calendar, Outlook or Apple Calendar, and the budget as a CSV.

It's a static site with no libraries and no build step. Everything runs in the browser.

![The planner](docs/planner.png)

## Where the budget curve comes from

Spend should follow demand, so the planner offers four shapes:

| Shape | Where it comes from |
|---|---|
| **Online shoppers** | **Measured.** Official "non-store" retail sales in Great Britain, 2022 to 2025, which are mostly online retailers. A week in November sells 35% more than a normal week, and one in December 25% more. |
| **Shoppers in non-food stores** | **Measured.** The same source for non-food shops. November is 26% up and December 38% up. |
| **Last-minute gift buyers** | **An assumption**, and labelled as one in the app. It peaks two weeks before Christmas, plus a 1.4× boost in the Black Friday and Cyber Monday weeks. Change it in [`js/plan.js`](js/plan.js). |
| **Even** | The same amount every week. Part weeks get a part share. |

The measured curves come from the Office for National Statistics, [Retail Sales Index, pounds data](https://www.ons.gov.uk/businessindustryandtrade/retailindustry/datasets/poundsdatatotalretailsales), November 2026 edition, under the Open Government Licence v3.0. [`build/build_curves.py`](build/build_curves.py) recalculates them. The ONS publishes one figure per month, so weeks in the same month get the same level: the curves show which month to favour, not which week. "A normal week" is the February to September average.

Weeks are counted back from Christmas Eve, so "2 weeks to Christmas" means the same thing every year. Budgets are rounded to whole pounds, and leftover pounds go to the biggest weeks, so the weeks always add up to the exact budget.

## How the dates work

- **Black Friday** is the day after the fourth Thursday of November, worked out for any year. **Cyber Monday** is three days later.
- **Last order dates** are inputs, because carriers change them every year. The defaults (17 December for standard, 22 December for express) are placeholders to check against your carrier.
- From Christmas Day onwards, the planner plans next year's Christmas.

## Run it

```bash
python3 -m http.server 8000   # then open http://localhost:8000
npm test                      # 7 tests, no dependencies (Node 18+)
```

## Tests

[`tests/plan.test.js`](tests/plan.test.js) checks:

- Black Friday and Cyber Monday dates for several years, including one where 1 November is a Thursday.
- The year rolls over on Christmas Day.
- Budgets add up exactly for every shape, the online plan peaks in November and the non-food plan in December, as the data does.
- Part weeks get a part share.
- The gift buyer boost follows Black Friday as it moves between weeks from year to year.
- Sends before the start date are dropped, and deadline reminders use your dates.
- The `.ics` and CSV exports escape commas, semicolons and quotes properly.

## Files

| File | What it does |
|---|---|
| [`js/plan.js`](js/plan.js) | All the logic, as pure functions with no page code: dates, pacing, send plan, exports |
| [`js/app.js`](js/app.js) | Reads the form, draws the chart and the calendar, and handles downloads |
| [`css/style.css`](css/style.css) | Layout, with a dark mode that follows your system setting |
