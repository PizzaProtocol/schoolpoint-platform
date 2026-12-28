# PDF Blank Field Detector Service

Microservice for automatic detection of input fields in flat/scanned PDF documents.

## Stack

- Python 3.12
- FastAPI + Uvicorn
- PyMuPDF (PDF rendering)
- OpenCV (computer vision pipeline)
- NumPy
- Pydantic v2

## Development

```bash
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

## API

```
POST /api/detect-fields
POST /api/pdf/detect-fields   # legacy PDF-only endpoint
POST /api/detect-text
Content-Type: multipart/form-data
Body: file=<PDF|image>
```

Returns detected blank fields compatible with SchoolPoint PdfFormFillLayer.

## CORS and authentication

- `CORS_ALLOWED_ORIGINS` — comma-separated browser origins (default
  `http://localhost:3000`). Origins are echoed with `Vary: Origin`; wildcard `*`
  is rejected when `CORS_ALLOW_CREDENTIALS=true`.
- `CORS_ALLOW_CREDENTIALS` — default `false`.
- `CORS_MAX_AGE` — preflight cache lifetime, default `600` seconds.
- `DETECTOR_API_KEY` — optional shared secret. When set, detector endpoints
  require `X-API-Key`; missing/invalid keys return `401` with CORS headers.
  `OPTIONS` preflight is always answered by CORS middleware without a key.
  When unset, auth is expected to be enforced by the reverse proxy/API
  gateway; the browser frontend does not send `X-API-Key`.

See `.env.example` for a production-oriented template.

## Documentation for AI Agents

Full architecture and detector documentation: [`docs/ai/pdf-detector-service.md`](../docs/ai/pdf-detector-service.md)

## Testing

```bash
uv run pytest
```
