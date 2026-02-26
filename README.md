# Studios-in-bmore

JavaScript utility to find studios in a radius around Baltimore City, MD and export contact details.

## Script

`find-baltimore-studios.js`

The script queries OpenStreetMap (Nominatim + Overpass) and returns:
- business name
- address
- email (if available)
- phone (if available)
- website
- coordinates

## Usage

```bash
node find-baltimore-studios.js
```

Optional flags:

```bash
node find-baltimore-studios.js \
  --radius-miles 30 \
  --output studios-baltimore.json \
  --csv studios-baltimore.csv \
  --enrich-websites
```

### Notes
- `--enrich-websites` attempts to extract emails and phone numbers from each business website when listed.
- Contact data is only as complete as public data sources.
