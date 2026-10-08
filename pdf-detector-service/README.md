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
POST /api/pdf/detect-fields
Content-Type: multipart/form-data
Body: file=<PDF>
```

Returns detected blank fields compatible with SchoolPoint PdfFormFillLayer.

## Documentation for AI Agents

Full architecture and detector documentation: [`docs/ai/pdf-detector-service.md`](../docs/ai/pdf-detector-service.md)

## Testing

```bash
uv run pytest
```
