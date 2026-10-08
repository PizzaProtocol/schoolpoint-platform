"""Text layer package — Phase 4.5 DocumentTextService.

Public API:
  from app.text.ocr_engine import OcrEngine, OcrWord, StubOcrEngine, get_ocr_engine
  from app.text.rapid_ocr import RapidOcrAdapter
  from app.text.types import TextSource, CoordinateSpace, TextWord, TextLine, TextPage, TextLayer
  from app.text.text_normalizer import normalize_ocr_word, normalize_ocr_words, normalize_pdf_word
  from app.text.coords import pdf_top_left_bbox_to_canonical, image_bbox_to_rect
  from app.text.pdf_native_extractor import PdfNativeTextExtractor
  from app.text.ocr_text_extractor import OcrTextExtractor
  from app.text.document_text_service import DocumentTextService
"""
