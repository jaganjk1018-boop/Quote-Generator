# Quote Generator with History

A full-stack **Quote Generator with History** web application built with Node.js, SQLite (`node:sqlite`), and vanilla HTML/CSS/JavaScript. It fetches random quotes from external APIs, normalizes the response payload, persists every fetched quote to a SQLite database, and provides search, favorites, payload inspection, and history management.

## Features

- **External API Integration & Fallback**: Fetches random quotes from [DummyJSON Quotes API](https://dummyjson.com/quotes/random) with automatic fallback to [ZenQuotes API](https://zenquotes.io/api/random) (or manual provider selection) and a 5-second request timeout.
- **SQLite Persistence**: Automatically saves every generated quote (`quote_text`, `author`, `source_api`, `external_id`, `is_favorite`, `fetched_at`) into `data/quotes.db`.
- **History & Filtering**: Browse previously generated quotes, search by text or author, filter favorites, copy quotes, or delete individual/all records.
- **API Payload Inspector**: Toggle the **Inspect Stored Record** drawer to view the normalized JSON saved to SQLite.
- **Zero External Dependencies**: Uses Node.js built-in `node:http`, `node:sqlite`, `fetch`, and `node:test`.

## Requirements

- Node.js `>= 22.13.0` (tested on `v24.18.0`)

## Getting Started

```bash
npm start
```

Then open <http://localhost:3000> in your browser.

## Running Tests

```bash
npm test
```

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check |
| `POST` | `/api/quotes/fetch` | Fetch a random quote from external API and save to SQLite |
| `GET` | `/api/quotes` | List saved quote history (`?search=`, `?favorites=true`) |
| `PATCH` | `/api/quotes/:id/favorite` | Toggle favorite state for a saved quote |
| `DELETE` | `/api/quotes/:id` | Delete a single quote from history |
| `DELETE` | `/api/quotes` | Clear all quote history |

---
Created by **Janakiraman E** · [jaganjk1018@gmail.com](mailto:jaganjk1018@gmail.com)
