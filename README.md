# ClueCheck

Looks for signs of forgery in documents, photos, videos, messages and ID data. Everything runs in the browser, so no file is uploaded.

**Live site:** https://cluecheck.onrender.com

Created by **Saiefedine Nefzi**: [LinkedIn](https://www.linkedin.com/in/saiefedine-nefzi-4678a1413/) · [GitHub](https://github.com/saiefedinetech)

![ClueCheck](docs/banner.png)

## See it work

![Checking an edited invoice, a photo, a message, a video and ID data](docs/demo.gif)

[Watch the 57-second video](docs/cluecheck-demo.mp4) or read the [test report](docs/live-test.md).

## What it checks

| Tool | Files | Looks for |
|---|---|---|
| Document | PDF, DOCX, XLSX, PPTX | Earlier versions kept inside the file, changes after a signature, editing software, dates that do not fit, amounts in another font, content placed on top, tracked changes, macros. Pages that are only pictures are read with text recognition |
| Photo | JPG, PNG, WebP, HEIC, AVIF, TIFF | AI labels (IPTC and Content Credentials), AI generator settings, editing software, copied areas, a hidden preview that differs, location data |
| Text in documents and photos | Latin letters | Wrong check digits in machine-readable lines, Emirates ID numbers and IBANs, impossible or contradicting dates, totals that do not add up |
| Video | MP4, MOV, WebM, MKV | AI labels, editing and conversion software, sound and picture of different lengths, plus single frames, slow motion and a checklist for your own eyes |
| Message | Text and links | Pressure, requests for money or codes, secrecy, imitated companies, disguised letters, risky links |
| Identity | Typed data | Check digits of passports, ID cards and IBANs, and differences from the name, date or number you were given |

## How to use it

1. Open **Check now** and choose a tool.
2. Drop a file, or paste the message or ID lines.
3. Read the clues. Each one says what was found and what could explain it.
4. If the PDF holds an earlier version, download it and compare.
5. Confirm with the sender another way, then save the report as PDF if you need it.

No file at hand? Choose **Try an example** in any tool.

![Result for an edited invoice](docs/result.png)

![Dashboard](docs/dashboard.png)

## What it cannot do

- It gives clues, not proof. A careful forgery may leave no trace, and "no warning signs" does not mean genuine.
- It does not decide whether a video is a deepfake.
- An AI picture without a label is not recognised.
- It finds digital signatures and Content Credentials but does not validate them.
- A forgery saved as a flat picture with correct numbers can pass. The result then says "Not enough to judge", not "clean".
- Text recognition can misread characters, so its findings never count as strong on their own.
- The level (none, some, strong) comes from fixed rule weights in `site/js/core/util.js`. It is not a probability.

## Privacy

- Files are read inside the page. The page's Content Security Policy blocks connections to other sites.
- Results, settings and history stay in the browser's storage and can be switched off or deleted.
- Identity checks are never stored.
- No account, cookies, ads or visitor statistics.

## Languages

English, French, Spanish, Italian, German, Chinese and Arabic (right to left). To add one, copy `site/i18n/en.json`, translate the values, then add the code to `LANGS` in `site/js/i18n.js`.

## Run it locally

Node.js 20 or later. There is nothing to install.

    npm start        # http://localhost:8000
    npm test

## Deploy on Render

1. In Render, choose **New**, then **Blueprint**, and select this repository.
2. Confirm. Render reads `render.yaml` and publishes the `site` folder as a free static site.

Each push to `main` updates the site.

## How it is built

Plain HTML, CSS and JavaScript modules, without a framework or build step.

| Folder | Content |
|---|---|
| `site/js/core` | The checks. They do not touch the page, so they run in Node for the tests |
| `site/js` | Interface, languages, storage |
| `site/data` | Scam phrases in seven languages, known companies and their domains |
| `site/samples` | Example files with invented names and amounts, made by `scripts/samples.py` |
| `tests` | Automated tests |

## Licence

Code: MIT, see [LICENSE](LICENSE). Included under their own licences: [PDF.js](https://github.com/mozilla/pdf.js) (Apache 2.0), [exifr](https://github.com/MikeKovarik/exifr) (MIT), [Tesseract.js](https://github.com/naptha/tesseract.js) with its English data (Apache 2.0), Figtree and Readex Pro fonts (OFL). The example photo is based on "coffee" by Rachel Michetti (CC0), from scikit-image. The portrait on the home page is not covered by the MIT licence.
