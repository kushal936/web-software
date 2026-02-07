# Data Insight Studio

A lightweight web app for uploading CSV or JSON datasets and getting automatic analysis:

- Dataset summary metrics (rows, columns, missing values)
- Auto-generated charts for categorical and numeric fields
- Plain-language insights for quick interpretation

## Run locally

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## Accepted formats

- `.csv` with a header row
- `.json` as an array of objects
