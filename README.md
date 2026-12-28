# MiDownloader

**English** | [Bahasa Indonesia](README.id.md)

A Chrome extension for downloading videos, photos, and music from web pages. Images can be saved one by one, as a PDF, as a ZIP, or as one long image.

## Installation
1. Download this project and extract it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `MiDownloader` folder.
4. To update: overwrite the old folder, click **reload** on the extension card, then press F5 on the web page.

## On-page download button
Available on Facebook, Instagram, TikTok, X, Threads, Pinterest, Pixiv, and Reddit. On other sites, hover over a video or photo.

* One click downloads the highest quality.
* The arrow next to it opens size options (with estimated MB), music, or subtitles when available.
* The number on the button shows how many files a post contains.

## Side bar
Click the extension icon or press `Alt+Shift+P`.

**Images**
1. Choose an **Image focus**, then click the images you want (Shift + click for a range).
2. Use the pencil to crop or rotate, and the arrows to merge images that were split.
3. Choose the output (PDF, single photos, ZIP, long image), then **Download**.

**Video**
1. Tick the videos (clicking the thumbnail works too), then press **Download**.
2. Each video lets you pick a size, or take only the music (MP3).
3. **Trim from / To** takes minutes:seconds, for example `0:05` to `1:20`.

The download list (icon at the bottom right) shows progress, with **Pause**, **Cancel**, and **Retry**.

## Settings
* **General**: file name pattern, save location, appearance, language, export and import.
* **Images**: button on photos, format, quality, PDF, gallery loading.
* **Video**: button on videos, posts with many files, MP3 quality.
* **Only for this site**: that site gets its own settings without changing the others.

## File names
Default pattern: `{platform} {@author} {datetime}`. Click a part in Settings to add or remove it.
`{@author}` is the username (for example `@juun`), `{author}` is the display name.

## Folders
| Download | Location |
|---|---|
| From the button, videos, PDF, ZIP | `Downloads/MiDownloader/<site>/` |
| Single photos or long image from the side bar | `Downloads/MiDownloader/<site>/<title>/` |

With **Save to a dedicated folder** off, files go straight to `Downloads`.

## Limitations
* YouTube is not supported.
* Protected (DRM) video cannot be downloaded.
* Sites can change how they load media at any time.
* Only download content you are allowed to keep, and respect the creator's rights.
