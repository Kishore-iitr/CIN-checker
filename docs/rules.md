# How CINs and LLPINs work

Researched on 24 December 2026. This file is the reference for `js/codes.js` and `js/parser.js`.

**How far to trust it.** The Ministry of Corporate Affairs (MCA) does not appear to publish a formal
CIN specification ([Ofin Legal][ofin] says the same). These rules come from guides, checked against real CINs
on company listing sites. The CINs were not looked up on the MCA portal itself.

Confidence: **Firm** = sources agree and a real CIN shows it. **Listed** = in published tables, but no real CIN
was found. **Disputed** = sources disagree.

## 1. CIN: 21 characters

`L 17110 MH 1973 PLC 019786`

| Position | Part | Rule |
|---|---|---|
| 1 | Listing | `L` listed, `U` unlisted |
| 2-6 | Industry | 5 digits |
| 7-8 | State or registrar office | 2 letters, section 2 |
| 9-12 | Year of incorporation | 4 digits, section 4 |
| 13-15 | Company type | 3 letters, section 3 |
| 16-21 | Registration number | 6 digits, zeros at the front count |

Sources: [Falcon eBiz][falcon], [Ofin Legal][ofin], [InstaFinancials][insta], [CAclubIndia][caclub].

- **There is no check digit.** A correct format does not prove that the company exists.
- **Industry is not translated.** Its meaning depends on which edition of the industry list applied. The page
  shows the digits only.
- **A CIN can change** when a company lists or delists, converts, or moves state. The year and registration
  number stay ([Falcon][falcon], [LegalJini][legaljini]). So a new state code with an old year is normal.
  Example: `U74999LH2017PTC009832` has the Ladakh code, though Ladakh became a separate territory in 2019.

## 2. State and registrar office codes

### Firm: more than one code for a place

| Place | Codes | Real CINs seen |
|---|---|---|
| Odisha | `OR` older, `OD` newer | `U51228OR2000SGC006372`, `U78300OD2023PTC042990` |
| Uttarakhand | `UR` older, `UT` newer | `U65990UR2021PLN012430`, `U47711UT2023PTC015440` |
| Telangana | `TG` from 2014, `TS` newer | `U74999TG2016FTC111204`, `U74102TS2023PTC174367` |
| Maharashtra | `MH`; `PN` Pune | `U29200PN2010PTC135895` |
| Tamil Nadu | `TN`; `TZ` Coimbatore | `U28939TZ2005PTC011912` |

LegalJini dates the switch to `OD`, `UT` and `TS` to 2023. Both old and new codes are accepted.
Telangana companies had `AP` before 2014 ([TaxGuru][taxguru-tg]).

### Firm: registrar offices opened on 16 February 2026

| Code | Office | State | Real CIN seen |
|---|---|---|---|
| `DC` | Delhi II | Delhi | `U46494DC2026PTC469662` |
| `MR` | Mumbai II | Maharashtra | `U25990MR2026PTC480161` |
| `ME` | Nagpur | Maharashtra | `U22193ME2026PTC474591` |
| `UW` | Uttar Pradesh II | Uttar Pradesh | `U82300UW2026PTC251929` |
| `WR` | Kolkata II | West Bengal | `U63120WR2026PTC295499` |

Start date: [TaxGuru][taxguru-roc]. Existing companies kept their CINs ([Falcon][falcon]).

### Firm: other codes checked against a real CIN

`AS` `BR` `CT` `DD` `DL` `DN` `GJ` `GA` `HR` `KA` `KL` `LH` `MH` `MP` `RJ` `TN` `UP` `WB`

- Ladakh is `LH` (`U15490LH2022PTC011306`). `LA` was not found anywhere.
- `DN` Dadra and Nagar Haveli (`U25209DN2020PTC005636`) and `DD` Daman and Diu (`U55101DD2007PTC004658`).
  No `DH` code was found for the merged territory.

### Listed: in published tables, no real CIN checked

`AN` `AP` `AR` `CH` `HP` `JH` `JK` `LD` `ML` `MN` `MZ` `NL` `PB` `PY` `SK` `TR`

### Disputed

- **`CG` for Chhattisgarh.** [CS Pratik][cspratik] lists `CG`; Falcon and Ofin list `CT`, and every real CIN found
  uses `CT` (`U24109CT2024PTC016376`). The page marks `CG` as "Check this".

## 3. Company types

| Code | Meaning | Confidence |
|---|---|---|
| `PTC` | Private limited company | Firm |
| `PLC` | Public limited company | Firm |
| `OPC` | One Person Company | Firm, `U28219ME2026OPC473512` |
| `NPL` | Not-for-profit (Section 8) company | Firm, `U99999MH1956NPL009708` |
| `GOI` | Central government company | Firm, in every table; Hindustan Aeronautics is the worked example |
| `SGC` | State government company | Firm, `U51228OR2000SGC006372` |
| `FTC` | Private subsidiary of a foreign company | Firm, `U19202TN2020FTC135697` |
| `PLN` | Nidhi (member savings) public company | Firm, `U65990KL2020PLN063790` |
| `GAP` | Public company limited by guarantee | Firm as public, `U91110WB1926GAP005483` |
| `GAT` | Private company limited by guarantee | Firm as private, `U74999MH1956GAT010662` |
| `ULL` | Public company with unlimited liability | Firm, `U99999MH1958ULL011199` |
| `ULT` | Private company with unlimited liability | Firm, `U22130DL2007ULT170188` |
| `FLC` | Public company; the rest is **disputed** | See below |

- **`FTC` settled.** CAclubIndia (2015) calls it a branch office of a foreign company. Falcon, LegalJini and
  InstaFinancials say private subsidiary, and listing sites class real `FTC` companies that way. Foreign branches
  get an FCRN, not a CIN.
- **`FLC` not settled.** InstaFinancials, CS Pratik, Ofin and Zauba say financial lease company. Falcon and
  LegalJini say public subsidiary of a foreign company. The page says so.
- **`GAP`/`GAT` wording varies.** Some guides say "general association". All agree on public or private.

## 4. Year

- A future year is not valid.
- A year before 1850 is not valid. The oldest active companies found date from 1863 ([SimplySetup][oldest]).
- `9999` is marked "Check this". Listing sites carry old CINs such as `U99999MH9999PLC007536`, where it seems to
  stand for an unknown year.
- `OPC` with a year before 2014 is allowed: the type can change on conversion and the year does not. No real
  example was found.

## 5. Combinations marked "Check this"

- `L` with a private, one-person or not-for-profit type. Their shares are not normally traded. Whether a private
  company with listed debt ever gets an `L` was not confirmed.
- Industry `00000` or registration number `000000`.

## 6. LLPIN: 3 letters and 4 digits

`AAA-1234`. Real examples: `ACA-6176`, `ACB-9902`. The hyphen is optional when typing. Letters run in order of
registration ([Razorpay][razorpay]). An LLPIN holds **no state, year or type**, so the page says that and does
not guess. LLPs have no shares, so listed or unlisted does not apply.

## 7. Other numbers people paste by mistake

| Number | Pattern used |
|---|---|
| PAN | 5 letters, 4 digits, 1 letter |
| TAN | 4 letters, 5 digits, 1 letter |
| GSTIN | 15 characters containing a PAN |
| DIN | 8 digits |
| ISIN | `INE` or `INF` style share code, 12 characters |
| Udyam | `UDYAM`, 2 letters, 9 digits |
| FCRN (foreign company) | `F` and 5 digits, from one example, `F04662` ([InstaFinancials][insta]). Guides disagree on length |

The PAN, TAN, GSTIN, DIN, ISIN and Udyam patterns are common knowledge and were not researched for this task.

The format of FLLPIN (foreign LLP) was not confirmed, so the page does not claim to recognise it.

[falcon]: https://www.falconebiz.com/blogs/cin-number-meaning-format-and-state-codes-explained.html
[legaljini]: https://legaljini.com/tools/cin-search/
[ofin]: https://ofinlegal.com/tools-calculators/cin-llpin-lookup/
[cspratik]: https://learn.cspratik.com/docs/other-resources/state-codes-cin-format/
[insta]: https://blog.instafinancials.com/2018/07/06/all-about-cin-and-its-structure/
[caclub]: https://www.caclubindia.com/articles/corporate-identity-number-cin--25559.asp
[taxguru-tg]: https://taxguru.in/?p=61316
[taxguru-roc]: https://taxguru.in/company-law/mca-defers-registrar-companies-jurisdictions-16th-february-2026.html
[oldest]: https://simplysetup.com/statistics/oldest-companies/
[razorpay]: https://razorpay.com/rize/blogs/what-is-llpin-meaning-importance
