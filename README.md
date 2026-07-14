# CategorizeOnce - Automatically categorize transactions without giving away your data

> **Note:** This is an enhanced fork of [heyjunlin/CategorizeOnce](https://github.com/heyjunlin/CategorizeOnce) by Junlin Shang, maintained by Warren Ho Kin and deployed at [categorizeonce.com](https://categorizeonce.com). It adds features not present in the original — see [Enhancements in this fork](#enhancements-in-this-fork) below.

Tracking your money is a good habit, but categorizing each transaction is tedious, and people tend not to persist with boring tasks. CategorizeOnce is a client-side web app that remembers how you categorize each payer/payee, creating mapping rules and storing them in your browser's local storage.

See it in action at https://categorizeonce.com.

## Features

- **Private**: process data locally; store mapping rules in the browser's local storage.
- **Flexible**: work with any bank statement in CSV format.
- **Subcategory**: use double colons to add subcategories, e.g., `Expense::Grocery`, `Income::Salary`, `Saving::Investment`.

## Enhancements in this fork

These features are added on top of the original CategorizeOnce:

- **Header selection** via a raw CSV parsing mode, for statements with non-standard headers.
- **Column exclusion** when importing a statement.
- **Expanded categories** — additional default income, expense, and personal categories.
- **Better mapping rules management** — sortable, filterable, and editable rules.
- **Sortable columns** in the categorization table — sort by any column, with automatic number and date detection (and a per-column control to correct the type or pick a date format).
- **Uncategorized highlighting** — uncategorized transactions are highlighted and counted, and sorting by Category floats them to the top so you can work through them quickly.
- **Filter by category** — narrow the categorization table to one or more categories (or just the uncategorized ones) while reviewing.
- **Resizable columns** in the categorization table — drag a column border to widen it, double-click to auto-fit it to its widest value, and hover any still-truncated value (including the category picker) to see it in full.

## Setup instructions

Although it's optional, if you use VS Code, I recommend developing any project inside a dev container. A `.devcontainer` folder is included in the repository and provides an easy start.

Run `npm run dev` to start the Vite dev server. If you use a dev container, use `npm run dev -- --host` instead.

## License

This project is licensed under the Apache License, Version 2.0 - see the [LICENSE](LICENSE) file for details.

Third-party dependencies are subject to their respective licenses - see the [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) file for details.
