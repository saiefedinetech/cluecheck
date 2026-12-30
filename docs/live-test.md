# Test, 30 December 2026

[Watch the video](cluecheck-demo.mp4) (57 seconds, no sound)

## Example files

| File | Result | Main clues |
|---|---|---|
| Invoice whose total was changed from 1,250.00 to 9,250.00 | Strong warning signs | Saved again after creation, PDF editor, later date, total in another font, total does not add up |
| Earlier version recovered from that invoice | No warning signs | Identical, byte for byte, to the original |
| Photo with one area copied elsewhere | Some warning signs | Editing software, later date, both copies outlined |
| Fake bank message | Strong warning signs | Pressure, request for a password, address imitating PayPal |
| Passport lines with one digit changed | Strong warning signs | Wrong check digits, different date of birth, expired |

## Pictures of documents

Invented specimen cards, saved as a picture inside a PDF.

| File | Result | Main clues |
|---|---|---|
| Correct machine-readable lines | Some warning signs | Picture turned into a PDF on a computer, expired |
| One digit changed in the lines | Some warning signs | The lines do not add up |
| Wrong Emirates ID number, expiry before issue | Strong warning signs | Wrong check digit, impossible date order |

Reading a page took about two seconds on the test computer.

## Search for copied areas

Tried on 16 pictures from scikit-image, each as it is and with one square copied elsewhere, saved as JPEG.

| | Result |
|---|---|
| Untouched pictures | 1 of 16 flagged, a close-up of grass |
| Pictures with a copied square | 9 of 16 found |
| Not searched | 3 pictures with too many plain areas |

Copies in plain areas, such as sky, are often missed.

## Other checks

- 15 ordinary PDF files from different programs gave no warning.
- A photo without details or a scanned page without findings gives "Not enough to judge".
- Protected, damaged and wrongly named files gave a clear message.
- Every page was opened in 7 languages at 5 screen widths, from 320 to 1280 pixels.

## Limits of this test

The video was recorded on a local copy with example files made for this purpose. These small tests show how the site behaves. They do not measure accuracy on real forgeries.
