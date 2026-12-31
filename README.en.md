# Hide private details before you share

Cover what's private in a PDF or photo and save a copy without it. Your file never leaves your device.

<sub><a href="README.md">Español</a></sub>

![A made-up bank statement with the email and phone covered](docs/screen-en.webp)

## Start

You need Node 20 or newer. There is nothing to install:

```
npm start
```

Open the address it prints, usually <http://localhost:8080>.

## Your own copy

It's just plain files, with no server or accounts. Upload them to any web host, even inside a folder of a site you already have. It works as is on GitHub Pages.

After the first visit it also opens without a connection. Browsers allow that only with `https`.

## What you can change

| What | Where |
|---|---|
| Every word on the screen, in Spanish and English | `app/tachar/textos.json` |
| The colors of the page | `app/base/base.css` and the top of `app/taller/taller.css` |
| What it suggests covering: accounts, emails, phone numbers | `app/tachar/core/find.js` |
| How the boxes are drawn and moved | `app/tachar/core/covers.js` |
| How the copy is made and checked | `app/tachar/core/build.js` |
| How a QR code is recognized | `app/tachar/core/qr.js` |
| The made-up example | `app/tachar/example.js` |

## Good to know

- The copy is made of pictures: nothing stays under the boxes, and its text can no longer be selected or searched.
- Before saving, it searches the copy for what you covered and checks that every box is black. If something fails, you don't get the copy.
- The suggestions can miss something. Look over each page: what you don't cover is still there.
- It can't find words in a photo or a scanned PDF. For those, you cover things by hand.
- It keeps nothing: when you close the page, everything is gone. Your original file doesn't change.
- It opens up to 200 pages at once.
- The page is not allowed to talk to other sites.

## Credits and license

PDFs are opened with pdf.js by [@mozilla](https://github.com/mozilla/pdf.js), and the copy is written with pdf-lib, using the version by [@cantoo-scribe](https://github.com/cantoo-scribe/pdf-lib). The font is Geist, by [@vercel](https://github.com/vercel/geist-font). Everything included, with its license, is in [THIRD_PARTY.md](THIRD_PARTY.md). The rest is MIT.
