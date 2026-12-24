# CIN and LLPIN checker

Paste Indian company numbers, one per line. The page says what each one means, and exactly what is wrong if it
isn't valid.

**Live page:** https://kishore-iitr.github.io/CIN-checker/

## What it does

- Reads CINs (companies) and LLPINs (LLPs): listed or unlisted, state, year and company type.
- Marks the exact characters that are wrong and suggests a fix for common mix-ups, such as the letter O for 0.
  It never changes a number by itself.
- Has three results: **Valid**, **Check this** (allowed but unusual) and **Not valid**.
- Copes with spaces, lower case, numbered lists, commas, spreadsheet rows, repeats and thousands of lines.
- Copies the results as a table or downloads them as CSV.
- Works in the browser. Pasted numbers are not sent anywhere.

## Limits

- **A valid format does not prove that a company exists.** CINs have no check digit, so confirm on the MCA website.
- MCA does not appear to publish a full CIN specification. The rules come from several guides and from real CINs on
  listing sites. [docs/rules.md](docs/rules.md) gives the source and confidence for each code, and what is disputed.
- The industry digits are shown but not translated, because their meaning changed between editions of the list.

## Code

Plain HTML, CSS and JavaScript. There is nothing to build or install.

| File | Job |
|---|---|
| `index.html`, `styles.css` | Page and design |
| `js/codes.js` | State and company-type tables |
| `js/parser.js` | Splits the paste, reads each number, finds problems |
| `js/export.js` | Copy and CSV |
| `js/app.js` | Connects the page to the parser |
| `tests/` | Tests, including inputs that once gave a wrong answer |

To add a state code, add one line to `STATES` in `js/codes.js`.

## Run it

```sh
node --test                 # tests, Node 20 or later
python -m http.server 5178  # then open http://localhost:5178
```

Fonts (Geist) load from Google Fonts. Independent demo, not run by MCA or FileSure.
