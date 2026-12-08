# Image recovery report

Generated 2026-12-08. No image was downloaded, replaced or substituted. Full list: `image-recovery-list.csv`
(216 rows: old URL, file, database references, status, recovery source, and the Internet Archive snapshot if one exists).

## Summary

| | Count | Archived copy exists (Internet Archive) |
|---|---|---|
| Missing images still used by a product, category or page | 24 | **24** |
| Missing images only known from old URLs (not used by current data) | 192 | 186 |
| Total | 216 | 210 |

The archived copies are the original files as the old site served them (`id_` snapshot links, image/jpeg or
image/png, original sizes up to about 2 MB). The 6 not archived are all unused by the current data.

## The 24 images the new site needs

Without these, the pages below show the "no image" placeholder. Nothing has been substituted.

| Old address | Used by | Archived copy |
|---|---|---|
| /images/uploads/bikes/HPIM0008.JPG | product 210 "Ridgeback MX25" (image+gallery) | 2013-12-14, 1880 KB |
| /images/uploads/bikes/HPIM0023.JPG | product 215 "Barracuda Azzurri" (image+gallery) | 2016-06-05, 2253 KB |
| /images/uploads/bikes/HPIM0047.JPG | product 225 "Raleigh Stowaway Ladies" (image+gallery) | 2013-12-15, 1282 KB |
| /images/uploads/catImages/1112012113832_1.jpg | category 56 "Folding Bikes" (image) | 2013-12-15, 17 KB |
| /images/uploads/catImages/1422012002526_1.jpg | category 82 "Racing Bikes" (image) | 2013-12-15, 28 KB |
| /images/uploads/catImages/1422012013408_1.jpg | category 81 "Mountain Bikes" (image) | 2013-12-15, 18 KB |
| /images/uploads/catImages/1472013133322_1.jpg | category 158 "Dawes" (image) | 2015-09-19, 14 KB |
| /images/uploads/catImages/1522012123232_1.jpg | category 45 "Our Bikes" (image) | 2013-12-15, 22 KB |
| /images/uploads/catImages/1832016125436_1.jpg | category 188 "Chelsea Club" [hidden] (image) | 2016-11-26, 71 KB |
| /images/uploads/catImages/2472012121852_1.png | category 123 "Accessories" (image) | 2013-12-15, 150 KB |
| /images/uploads/catImages/2472012124922_1.jpg | category 53 "Baskets" (image) | 2013-12-15, 23 KB |
| /images/uploads/catImages/2992015003940_1.jpg | category 55 "Single Speed Bikes" (image) | 2016-06-05, 24 KB |
| /images/uploads/catImages/31122013150757_1.jpg | category 161 "Genesis Bikes" (image) | 2015-09-19, 14 KB |
| /images/uploads/catImages/322015174322_1.jpg | category 180 "Inner Tubes" (image) | 2015-09-19, 5 KB |
| /images/uploads/catImages/5112012121138_1.jpg | category 153 "Kids Bikes" (image) | 2013-12-15, 16 KB |
| /images/uploads/catImages/5112012122053_1.jpg | category 154 "BMX" (image) | 2013-12-15, 14 KB |
| /images/uploads/catImages/522015151417_1.jpg | category 181 "Maintenance Products" (image) | 2015-04-12, 9 KB |
| /images/uploads/docImages/1822012000148_1.jpg | info 7 "Jobs" (image) | 2013-12-15, 24 KB |
| /images/uploads/docImages/432019132915_1.jpg | info 13 "Help" (image) | 2019-09-08, 16 KB |
| /images/uploads/docImages/432019132915_2.jpg | info 13 "Help" (imageTwo) | 2019-09-08, 16 KB |
| /images/uploads/docImages/532019130545_2.jpg | info 7 "Jobs" (imageTwo) | 2019-09-08, 16 KB |
| /images/uploads/docImages/632019104514_1.jpg | info 6 "Return Policy" (image) | 2023-12-03, 22 KB |
| /images/uploads/docImages/632019104514_2.jpg | info 6 "Return Policy" (imageTwo) | 2023-12-03, 25 KB |
| /uploads/flashbanner/9112023120732.jpg | banner 6b16a1eb45a00b11b0610919 "winter" [inactive] | 2023-11-21, 35 KB |

## How to recover them (pick one; owner action or approval needed)

**Option A, preferred: copy the originals from IONOS (owner).**
1. IONOS → Hosting → **Webspace** (File Manager), or connect with SFTP.
2. Open the CubeCart folder → `images/uploads/`.
3. Download the whole `uploads` folder (or at least the 24 files above, keeping their sub-folders:
   `bikes/`, `catImages/`, `docImages/`).
4. Put it in `D:\Web development\stationbackup-latest\images\uploads\` and tell me. I will compare it with the
   API's image folder and copy only missing files, so no existing image is overwritten.

**Option B: download the 24 archived copies from the Internet Archive.**
This needs your explicit approval, because it downloads files: 24 images, about 5.9 MB in total, from
`web.archive.org` (links in the CSV, column `wayback_snapshot`). They would be saved to a new folder, checked to
be real images, and then uploaded to the staging API's `public/images/uploads/` under their original names.

Either way the images keep their original file names, so no database change is needed.

## Full image test (all 1,221 product images, 2026-12-08)

`finalTestSuite.mjs` requested every product's main image from the API: **1,203 load, 18 fail.** The 18 failures are:

| Cause | Images | Fix |
|---|---|---|
| The address contained `'`, which the test escaped incorrectly | 2 (Oxford pedal, Kryptonite lock) | Test fixed. The images are fine. |
| File is on the server, but its name was mangled when the old images were unzipped (`26”` stored as `26ΓÇ¥`) | 2 main images (Commute Ex Gents 21”, Commute Ex Ladies 15”), plus 70 more mangled copies (thumbnails, `medium/`, `tiny/`, other products) | Run `node src/scripts/fixImageFilenames.mjs <uploads folder>` (dry run), then add `--apply`. It renames only, never overwrites. Run it on the **staging API copy** first. |
| Original file missing; only a smaller `medium/med_…` copy of the same photo exists | 6: Mongoose Rockadile 26”, British Eagle Verona 26”, Peugeot Red Formula 26”, Used Specialized 26”, Commute Ex Gents 19”, Commute Ex Ladies 17” | Copy the originals from IONOS (Option A). The old folder `all ` ends in a space, which Windows drops, so these were lost when the files were copied through Windows. Copy them with SFTP straight to the server, not through Windows. If they are not on IONOS, the owner can approve using the `med_` copy (same photo, lower resolution). |
| Original missing, not in the Internet Archive index | 8 `bikes/HPIM00xx.JPG` (0002, 0003, 0006, 0008, 0023, 0032, 0035, 0047) | 0008, 0023 and 0047 have archived copies (table above). The other 5 must come from IONOS. |

None of these images has been replaced or substituted.
