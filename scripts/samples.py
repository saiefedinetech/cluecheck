# ClueCheck by Saiefedine Nefzi. MIT licence.
"""Builds the example files in site/samples and the test files in tests/files. Every name and number is invented.
Needs: pip install reportlab pypdf pillow numpy scikit-image   and ffmpeg."""
import io, subprocess, sys, zipfile
from pathlib import Path
import numpy as np
from PIL import Image, PngImagePlugin
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject, TextStringObject
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from skimage import data

ROOT = Path(__file__).resolve().parent.parent
OUT, TEST = ROOT / "site/samples", ROOT / "tests/files"
OUT.mkdir(parents=True, exist_ok=True); TEST.mkdir(parents=True, exist_ok=True)


def invoice(total_font="Helvetica", total="1,250.00"):
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    c.setTitle("Invoice 2041"); c.setAuthor("Northwind Example Ltd"); c.setCreator("Billing Suite 4"); c.setProducer("Billing Suite 4")
    c.setFillColorRGB(.12, .1, .35); c.rect(0, 770, 600, 80, fill=1, stroke=0)
    c.setFillColorRGB(1, 1, 1); c.setFont("Helvetica-Bold", 26); c.drawString(50, 798, "INVOICE")
    c.setFont("Helvetica", 11); c.drawRightString(545, 800, "Northwind Example Ltd")
    c.setFillColorRGB(.1, .1, .15)
    c.drawString(50, 730, "Bill to: Sample Customer"); c.drawRightString(545, 730, "No. 2041")
    y = 680
    for label, amount in [("Item", "Amount"), ("Design work", "400.00"), ("Hosting, 12 months", "240.00"), ("Support", "180.00"), ("Training day", "350.00"), ("Travel", "80.00")]:
        c.setFont("Helvetica-Bold" if label == "Item" else "Helvetica", 12)
        c.drawString(50, y, label); c.drawRightString(545, y, amount); c.line(50, y - 9, 545, y - 9); y -= 32
    c.setFont("Helvetica-Bold", 14); c.drawString(50, y - 10, "Total")
    c.setFont(total_font, 14); c.drawRightString(545, y - 10, total)
    c.setFont("Helvetica", 11); c.drawString(50, y - 70, "Example document. The company, customer and amounts are invented.")
    c.save()
    return buf.getvalue()


def stamp(raw, created="D:20260303091500Z", modified="D:20260303091500Z", **more):
    w = PdfWriter(clone_from=PdfReader(io.BytesIO(raw)))
    w.add_metadata({"/CreationDate": created, "/ModDate": modified, "/Creator": "Billing Suite 4", "/Producer": "Billing Suite 4", **more})
    out = io.BytesIO(); w.write(out)
    return out.getvalue()


clean = stamp(invoice())
(TEST / "clean.pdf").write_bytes(clean)

# Edited copy: same file saved again in place, with a different total in another font.
edited = PdfWriter(fileobj=io.BytesIO(clean), incremental=True)
page = edited.pages[0]
changed = PdfReader(io.BytesIO(invoice("Times-Roman", "9,250.00"))).pages[0]
page[NameObject("/Contents")] = edited._add_object(changed["/Contents"].get_object().clone(edited))
fonts = page["/Resources"]["/Font"]
for name, font in changed["/Resources"]["/Font"].items():
    fonts[NameObject(name)] = edited._add_object(font.get_object().clone(edited))
edited.add_metadata({"/ModDate": "D:20260319221000Z", "/Producer": "iLovePDF"})
buf = io.BytesIO(); edited.write(buf)
(OUT / "invoice-edited.pdf").write_bytes(buf.getvalue())

# Photo with one object copied elsewhere in the picture. Source: "coffee" by Rachel Michetti, CC0, shipped with scikit-image.
photo = data.coffee().copy()
exif = Image.Exif(); exif[271] = "ExampleCam"; exif[272] = "X100"; exif[305] = "Adobe Photoshop 26.0"; exif[306] = "2026:04:02 18:20:00"
exif.get_ifd(0x8769)[0x9003] = "2026:03:12 10:05:00"
Image.fromarray(photo).save(TEST / "photo.jpg", quality=92)
patch = photo[300:385, 380:540].copy(); photo[20:105, 10:170] = patch
Image.fromarray(photo).save(OUT / "photo-edited.jpg", quality=92, exif=exif)

info = PngImagePlugin.PngInfo(); info.add_text("parameters", "a quiet harbour at dawn\nSteps: 28, Sampler: Euler a, CFG scale: 7, Seed: 1")
g = np.linspace(0, 1, 256); art = np.stack([np.outer(g, g), np.outer(g[::-1], g), np.outer(g, g[::-1]) * .5 + .4], 2)
Image.fromarray((art * 255).astype("uint8")).save(TEST / "ai.png", pnginfo=info)
xmp = b'<x:xmpmeta xmlns:x="adobe:ns:meta/"><Iptc4xmpExt:DigitalSourceType>http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia</Iptc4xmpExt:DigitalSourceType></x:xmpmeta>'
Image.fromarray((art * 255).astype("uint8")).save(TEST / "ai-label.jpg", xmp=xmp)

W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
with zipfile.ZipFile(TEST / "contract.docx", "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>')
    z.writestr("docProps/core.xml", '<cp:coreProperties xmlns:cp="c" xmlns:dc="d" xmlns:dcterms="t"><dc:creator>Dana Example</dc:creator><cp:lastModifiedBy>Unknown User</cp:lastModifiedBy><cp:revision>9</cp:revision><dcterms:created>2026-01-05T08:00:00Z</dcterms:created><dcterms:modified>2026-02-20T21:00:00Z</dcterms:modified></cp:coreProperties>')
    z.writestr("word/document.xml", f'<w:document {W}><w:body><w:p><w:ins w:id="1" w:author="Unknown User"><w:r><w:t>9,000</w:t></w:r></w:ins><w:del w:id="2" w:author="Unknown User"><w:r><w:delText>900</w:delText></w:r></w:del></w:p></w:body></w:document>')

ff = ["ffmpeg", "-y", "-loglevel", "error"]
subprocess.run(ff + ["-f", "lavfi", "-i", "testsrc2=s=640x360:d=6:r=25", "-f", "lavfi", "-i", "sine=f=330:d=4.5", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "30", "-c:a", "aac",
                     "-metadata", "creation_time=2026-05-04T10:00:00Z", "-movflags", "+faststart", str(OUT / "clip-resaved.mp4")], check=True)
print("done")
