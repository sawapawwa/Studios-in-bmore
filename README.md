# Studios-in-bmore

Find studios around Baltimore and export contact info (name, address, phone, email, website).

## Option 1: Easy Web Interface (recommended)

If command line feels confusing, use the browser UI.

### 1) Install dependencies

```bash
npm install
```

### 2) Start the app

```bash
npm start
```

### 3) Open in your browser

Visit:

```text
http://localhost:3000
```

From the UI you can:
- enter center location (default `Baltimore City, MD`)
- choose radius in miles (default `30`)
- optionally enrich phone/email from websites
- view results in a table
- download CSV or Excel

## Option 2: Command Line

```bash
npm run cli -- --radius-miles 30 --excel studios-baltimore.xlsx
```

Other flags:
- `--center "Baltimore City, MD"`
- `--output studios-baltimore.json`
- `--csv studios-baltimore.csv`
- `--excel studios-baltimore.xlsx`
- `--enrich-websites`

## Output fields

- business_name
- address
- city
- state
- postcode
- phone
- email
- website
- latitude
- longitude
- source
