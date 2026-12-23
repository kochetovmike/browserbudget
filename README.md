# BrowserBudget

An expense tracker that runs entirely in the browser: https://kochetovmike.github.io/browserbudget/

- **Expenses** with category, account, date and note; filters (period or custom dates, category, account, type), search, and CSV export of the filtered list
- **Recurring payments**: weekly, monthly, quarterly, yearly, several times per period, or on dates you choose. They become expenses when due
- **Categories and accounts**: 12 preset categories, bank, card and cash accounts, all editable, with an optional monthly limit per category
- **Overview** by month or year: totals, trend, categories, accounts and upcoming payments
- **Private and offline**: no account, no server. Data stays in the browser and can be saved to a JSON file

## Your data

Everything is stored in this browser only. Use **Settings & data → Save as** for a backup or to move to another device.
Clearing the browser data deletes it. Safari also deletes it after seven days without a visit, unless the app is installed.

## Install as an app

Use the **Install as app** button at the top right of every page. On iPhone and iPad: Safari **Share → Add to Home Screen**.

## Development

A static site without a build step or dependencies. Serve the folder (`python -m http.server 8000`) and run the tests with `node --test` (Node 22).

Pushing to `main` tests and deploys the site to GitHub Pages. This needs **Settings → Pages → Source: GitHub Actions** once in the repository.
