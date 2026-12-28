"""Custom exceptions for the PDF detector service."""


class InvalidPdfError(Exception):
    """Raised when the input PDF cannot be parsed or processed."""


class PdfLimitExceededError(Exception):
    """Raised when a PDF exceeds configured page/pixel safety limits."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
