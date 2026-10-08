"""Custom exceptions for the PDF detector service."""


class InvalidPdfError(Exception):
    """Raised when the input PDF cannot be parsed or processed."""
