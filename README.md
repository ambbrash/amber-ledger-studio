# Amber Ledger Studio — standalone export

Exported from the existing Amber Ledger Studio Site, source repository main branch, commit `4b8b1b2a996422d9d700b507548fa912c9dbf148` (Site metadata version 12). No changes were pushed, deployed, or made to the hosted Site.

## IMPORTANT — save your personal ledger now

The Site has **no hosted D1 database bindings or tables**. The application saves your ledger in the browser profile where you use it. Git does not contain personal records.

1. Open your original Site at https://amber-ledger-studio.ambbrsh.chatgpt.site using your normal browser and profile.
2. Go to **Settings → Ledger data → Download backup**. Retain the JSON file privately. Do this on each browser/device where you have entered different data.
3. Note your selected theme and font under Appearance. The original Site's built-in backup does not include those two preferences.
4. Start the standalone application below, open **Settings → Restore backup**, choose your JSON, and confirm replacement. Manually set the same theme/font if needed. Reload and check balances, accounts, transactions, budgets, receipt photos and reports.
5. Keep the original backup offline. The JSON is the full-fidelity format; CSV is useful for spreadsheets but omits linked records, receipts, budgets, and other settings.

For advanced users, `migration/export-original-console.js` is an optional read-only browser-console helper that includes saved appearance preferences. On the original Site, open developer tools, review the script, and run it there; it only reads this origin's browser storage and downloads a JSON file. Never paste unreviewed code into a console. The regular Settings route is preferred.

**Actual personal records are not included in the ZIP:** this environment does not have access to your browser's IndexedDB/localStorage. `migration/data-export-status.json` documents the gap and is not a substitute for a backup. Sample data already present in the original code is not your data.

## Run locally

No build, npm install, database server, API key, ChatGPT subscription, or account required. Use Python 3:

```sh
cd Amber-Ledger-Studio
python -m http.server 8000 --directory dist
```

On Windows, use `py -m http.server 8000 --directory dist` if `python` is unavailable.
Open http://localhost:8000. Keep the terminal running. Do not double-click the HTML directly: browser features such as OCR workers, secure-context UUIDs, and IndexedDB are more reliable under HTTP localhost or HTTPS. To edit in VS Code, open this folder; use its integrated terminal for the server.

## Architecture and files

- `dist/index.html`: page shell, navigation, dialog, receipt/CSV inputs.
- `dist/app.js`: ledger state, IndexedDB persistence, routes, transactions, accounts, calendar/reports, export and settings.
- `dist/planning.js`: budget rollover, goals, bills, subscriptions, net worth, splits, linked transfers, receipt review and merchant rules.
- `dist/import.js`: CSV mapping, preview, sign handling and duplicate detection.
- `dist/receipt.js`: image preprocessing and local OCR parsing.
- `dist/ocr/`: bundled Tesseract JS worker, WebAssembly core, English language data and upstream licenses; no OCR service or API key required.
- `dist/appearance.js` and CSS: original themes, responsive layouts, and font selections.
- `dist/backup.js`: standalone restore, validation, full JSON backup including appearance.
- `dist/fonts/`: bundled Inter and Manrope regular/bold fonts with SIL OFL licenses.
- `migration/`: data export status, optional original-origin backup helper, and source diffs documenting the migration.
- `tests/`: synthetic-data regression tests (not real financial data).

All original tracked application files and OCR assets were copied. The only modifications to original runtime files are the backup/restore controls and the local-font stylesheet link; the new backup module and fonts are additions. No framework or backend existed, and no ChatGPT runtime calls were found in the application code. The old hosting identity manifest and Git credential configuration were intentionally excluded because they are specific to ChatGPT Sites; source diffs allow review of modifications.

The original CSS imports Geist, Inter, Manrope and Outfit from Google Fonts. Original imports are preserved to retain appearance when the Internet is available. Inter and Manrope also have local static 400/700 faces. Geist and Outfit font binaries were not present in the repository or environment and could not be fetched under this environment's network restrictions. Offline those choices use the original system fallback. If exact offline typography is required, obtain the licensed variable font files from their upstream distributions, add local @font-face declarations, include their licenses, and remove the Google CSS imports.

## Storage and restoration

Browser storage is isolated by scheme, hostname, port, and browser profile. IndexedDB database `amber-ledger-studio-v1-records`, object store `ledger`, key `current` saves `{state,revision}`. Legacy localStorage key `amber-ledger-studio-v1` is a fallback. Appearance is separately saved at `amber-ledger-appearance`.

- Accounts are related to transactions by account ID. A transfer is a two-row shared transfer ID; splits are embedded within entries. Receipt images are embedded data URLs and OCR metadata appears alongside the images. Categories, goals, budgets, bills, net worth snapshots, merchant rules and receipt inbox are part of state.
- Currency in the primary ledger is USD integer cents; receipt OCR metadata uses dollar amounts.
- Restore accepts the legacy bare state object as well as the new versioned envelope. It validates core data and preserves full records without generating replacement IDs. Restore replaces (does not merge) the current local ledger and calls the original save path. Close other ledger tabs first; original conflict handling prevents concurrent edits.
- No DB setup or SQL import needed. Browser storage is initialized when opened. No cloud synchronization or backups are automatic.

## Hostinger deployment

This is a static website, so shared hosting should be sufficient (including a static site on Hostinger). Use an HTTPS-enabled private subdomain or directory. Upload the contents of `dist/`, retaining all subdirectories, to the corresponding document root (often `public_html` for the main domain). Do not upload the ZIP, README, migration scripts, test files, or financial backups to the public root. Open the site URL and restore the private backup in the browser. Routes are hash-based; no rewrite rules are necessary.

The original Site's ChatGPT-based private access is **not** portable. Standalone code has no login, and anyone with the URL can load the app shell; they cannot see your browser's private records merely by visiting. Nonetheless use hosting access protection if the app is intended only for you. Do not publish actual backups in GitHub or to a web server. Browser records are not encrypted by the app; use a protected operating-system profile, and make regular private exports. If you wish to sync between devices, a server database, authentication, authorization and encrypted backups would be a separate development project. For your current local workflow, the static app avoids that complexity.

## Verification and known limits

- Run `node --test tests/backup.test.cjs` from this folder (Node 18+). Tests cover original backup acceptance, portable backup round trip, record/receipt preservation, relationship validation, malformed input, restore persistence calls, and bundled dependency references.
- All first-party JS was syntax-checked with Node. ZIP integrity and the original source-file inventory were checked; see `migration/test-results.txt`.
- Browser-level interaction/visual and actual OCR recognition were not verified in this run; a shared preview was already occupied. No personal data was available for import testing. The tests use synthetic examples, and the restore workflow calls the same save routine as the original UI.
- Original authentication is not replicated. Google-hosted Geist/Outfit fonts need internet or a future local copy. No new database or sync functionality was invented.
- Before deleting anything or relying on the standalone copy, verify your imported data and test receipt OCR in your own browser. This export does not delete or alter the original Site.

## GitHub development workflow

This repository is public for free GitHub Pages hosting. Clone it locally and open it in VS Code:

```sh
git clone https://github.com/ambbrash/amber-ledger-studio.git
cd amber-ledger-studio
python -m http.server 8000 --directory dist
```

Edit the files under `dist/`, run the tests above, and commit only source code. Never commit real financial backups, bank statements, receipt photos or credentials. Keep backups outside the repository. GitHub Pages publishes only the static app from `dist/` using `.github/workflows/pages.yml`. Every push to `main` runs the backup tests and automatically redeploys. Live URL: https://ambbrash.github.io/amber-ledger-studio/. There is no login or hosted database. Browser data is isolated by origin, not path: other apps on the same `ambbrash.github.io` origin may access the same browser storage. For sensitive records use a separate dedicated browser profile or an independently hosted, access-controlled origin. Keep private backups outside the repository.

Before pushing updates, run `git status` and review the staged files.
