# TPC Youth Formal 2026 Photo Booth

A browser-based, three-photo booth for iPhone, iPad and desktop. The app runs as a static HTML page with local JavaScript files. Guest images are processed in memory on the device. Use **New Photo Session** to release the previous group's photos. PNGs that an operator downloads or saves remain on that device.

## Run locally

From the `Youth_Photo_Booth` folder:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://localhost:8000/>. To try the full flow without a camera, use <http://localhost:8000/?demo=1> and select **Load sample photos**. Live camera access through `getUserMedia` requires HTTPS or localhost. A development machine's plain HTTP LAN address can show the page on an iPad, but live camera access needs an HTTPS URL such as the deployed GitHub Pages site.

## Add the original frames

The five supplied JPG originals are already in `assets/`. The app checks the WebP filename for each frame, then the matching uppercase `.JPG` filename, then uses the illustrated fallback. Future copies of the originals go in the same folder. Refresh after adding or updating artwork.

| File | Theme | Default background |
| --- | --- | --- |
| `IMG_2955.webp` | Midnight Sparkle | Original |
| `IMG_2957.webp` | Classic Elegance | Original |
| `IMG_2961.webp` | Golden Celebration | Original |
| `IMG_2962.webp` | Timeless Gold | White |
| `IMG_2963.webp` | Royal Art Deco | White |

Only decorative artwork belongs in the repository. Stage the app files and the intended artwork explicitly so guest photos stay out of Git.

## Publish to GitHub Pages

Create an empty GitHub repository. GitHub Free supports Pages from a public repository. In the project folder, run the commands below using your actual username and repository name. If you already initialized Git or set an origin, use the existing configuration.

```sh
git init -b main
git add index.html frame-layout.js frame-branding.js frame-editor.js README.md .gitignore .nojekyll assets/.gitkeep
git add assets/
git commit -m "Build TPC Youth Formal photo booth"
git remote add origin https://github.com/USERNAME/REPOSITORY-NAME.git
git push -u origin main
```

The image allowlist in `.gitignore` matches the five original designs in WebP or JPG form. Review `git status --short` before committing.

In the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, set the branch to **main** and the folder to **/(root)**, then save. When GitHub reports the deployment is ready, open `https://USERNAME.github.io/REPOSITORY-NAME/`. Enable **Enforce HTTPS** if it is available and unchecked. The app uses relative artwork paths and serves directly from the repository root. [GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Set up the iPad and printer

1. Open the HTTPS site in Safari. To add a Home Screen icon, use **Share → Add to Home Screen** and turn on **Open as Web App** where offered. Test printing in the launch mode you plan to use at the event. [Apple iPad guide](https://support.apple.com/guide/ipad/bookmark-a-website-ipadc602b75b/ipados)
2. Load the SELPHY with matching postcard-size paper and ink cassette. On the printer, open **Wi-Fi settings → Connection Settings → Other → Via Wireless Router → Find wireless routers**. Select the event network and enter its password. Ensure the router offers 2.4 GHz for the printer, and connect the iPad to the same local network. [Canon router setup](https://cam.start.canon/en/P001/manual/html/UG-04_Print_PC_0020.html)
3. In the booth, tap **Start Photo Booth → Enable camera** and allow access. Use the live countdown or use **Camera or library** to take or choose images individually. Review, retake, replace, remove or reorder the photos before customizing.
4. On iPhone or iPad, tap **Print Photo** to open the native share sheet with the full-resolution PNG. If **Print** is listed, choose it and select **Canon SELPHY CP1500**. Check **Photo** media and **Postcard / 4 × 6 in** where available. If **Print** is missing, choose **Save Image**, then open the image in Photos and tap **Share → Print**. Canceling the share sheet keeps the current photo and lets you try again. [Apple Photos printing guide](https://support.apple.com/en-afri/guide/iphone/iph1ac0b04b/ios) · [Canon AirPrint guide](https://cam.start.canon/en/P001/manual/html/UG-03_Print_Wi-Fi_0030.html)
5. To restrict the iPad to the booth during the event, enable **Settings → Accessibility → Guided Access**, configure a passcode, open the booth, then triple-click the top button or Home button on older devices. Start Guided Access and check that camera, printing and sharing remain usable in that mode. [Apple Guided Access guide](https://support.apple.com/en-gb/111795)

### Troubleshoot the print

- **Printer missing.** Check that the iPad and SELPHY can reach one another on the same local network. Guest Wi-Fi isolation can block discovery. Check the printer's Wi-Fi status and reopen the print dialog. [Canon troubleshooting](https://cam.start.canon/en/P001/manual/html/UG-07_Reference_0020.html)
- **Share sheet will not open.** Tap **Save Photo**, then touch and hold the preview to save it to Photos. Open the saved image in Photos and tap **Share → Print**. **Download PNG** and **Share Photo** are also available from **Save Photo** when supported. [Apple Photos printing guide](https://support.apple.com/en-afri/guide/iphone/iph1ac0b04b/ios)
- **Wrong paper size, margins or clipping.** On iPhone or iPad, print the saved image from Photos and check the AirPrint preview before printing. The desktop browser fallback requests a portrait 4 × 6-inch page with zero margins. The browser or printer may override those settings. If the desktop dialog closes and the booth is still waiting, choose **Done with print dialog**.
- **Live camera unavailable.** Use **Camera or library** for three individual photos. If an image format will not open, choose a JPEG or PNG.
- **Front-camera framing.** In portrait, the viewfinder shows the whole stream Safari provides and mirrors the saved selfie to match. If Safari exposes a lower zoom setting, the booth requests it. Camera lens and field-of-view options are controlled by Safari and the device.
- **Before guests arrive.** On the actual iPad, test front/rear switching, permission prompts, one native camera capture, one library upload, PNG download or sharing, one canceled print and one real print. Check margins, color and legibility on paper before finalizing the artwork.

## Edit frame layouts

1. From Welcome or Customize, tap the gear and confirm **Open operator frame settings**. Select a frame, background and layout. The editor uses your current three photos or a set of portrait samples.
2. Use **Edit layer** to choose **All photos**, one photo, or **Event banner**. Group size, spacing, and alignment keep the preset arrangement. An individual width or height change scales that photo proportionally. Open **Advanced photo settings** for individual offsets, border, rotation and layer order. Drag the selected photo or group in the preview, or drag directly from the banner to move it.
3. Open **Event Branding** to pick a placement or change the banner's centre, size, or scale. **Original Position** returns to the artwork's original ribbon location. The banner always sits above the photos.
4. Choose **Save Layout**. The editor asks for acknowledgement when photos overlap or cover decorative artwork. Layouts that fully hide a photo, clip the banner, or extend a rotated photo or border outside the print cannot be saved. If a new set of photos makes a saved composition unsafe, the booth keeps the settings and uses the built-in preset for that print.
5. Use **Manage frame layouts** to copy the current preset to another theme or background, apply it everywhere, spread banner position, or restore built-in settings. Use **Guest layout choices** to enable presets and choose the default for new sessions.

Layouts are saved independently for each frame, background, and preset. Settings from version 1 are loaded into the matching **Classic Stack** layouts with their original offsets, sizes and gaps. The first save writes version 2. Version 1 and version 2 JSON can both be imported.

To transfer settings, choose **Transfer settings → Export Settings as JSON**, AirDrop the file to the iPhone, then use **Import Settings from JSON** on the iPhone. Clipboard transfers and manual JSON entry are also available. Settings are tied to the browser and site address. Export a copy before resetting them. Guest photographs stay in memory and are excluded from the settings file.

## Customize the booth code

Open `index.html` and find the `THEMES` configuration in the script. Coordinates are measured on the full 1200 × 1800 canvas from the top left. The output PNG carries 300 PPI density metadata and the desktop print fallback uses an explicit 4 × 6-inch print box.

- **Placement.** Set each theme's `interior.width`, `top`, `bottom` and `gap` to define the safe centered column. The Classic Stack layout fits each complete photo proportionally. The five creative layouts use adaptive cells in `frame-layout.js`. Adjust `stroke` and `ink` for the exterior photo borders.
- **White processing.** For dark artwork, `black` and `shadow` set the smooth luminance transition. `saturation` and `chroma` protect colored motifs, and `matte` describes the dark paper color under antialiased edges. The renderer derives a separate transparent ribbon and a reconstructed background from each original using the masks in `frame-branding.js`. The cutout keeps the original dark paper behind the lettering for contrast and is shared by both background variants. Timeless Gold also supports a separate foreground layer for its gold rules. Classic Elegance uses the cream-specific branch to lighten the light, warm paper and preserve the dark navy. Use `light` and `warmth` to tune its paper range. If a frame's conversion is unsuitable, set `defaultPaper` to `'original'` while you tune its mask or thresholds.
- **Validate original artwork.** The layout and masks were fitted to the five supplied JPGs. If you replace one, compare both variants in demo and check the footer and corners before making a physical test print.
- **Countdown.** Set `TIMING.first` to 3 or 5 for the default first-photo countdown. Set `TIMING.gap` to the number of seconds between subsequent exposures. The guest can change the initial countdown on the capture screen.
- **Future designs.** Replace a theme's configuration or add to `THEMES` with a relative artwork path, a fallback style, interior bounds and white-processing settings. To feature an additional design on the welcome screen, add a corresponding `.hero-print` canvas and positioning style. Allowlist new artwork filenames in `.gitignore` and verify both variants before pushing.
- **Demo controls.** Append `?demo=1` to the local or hosted URL, load the illustrated sample photos, switch through all frames, and compare the backgrounds. Turn on **Photo alignment** and **Print safe area** to inspect the layout. Guides are separate screen elements and are excluded from the PNG and print. Remove the query parameter for guest mode.
