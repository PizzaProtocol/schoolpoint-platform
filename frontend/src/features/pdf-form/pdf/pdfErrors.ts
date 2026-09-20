export class AcroFormPageResolutionError extends Error {
  constructor(fieldName: string) {
    super(`Cannot deterministically map widget "${fieldName}" to a page`);
    this.name = 'AcroFormPageResolutionError';
  }
}

export class PdfPasswordError extends Error {
  constructor() {
    super('PDF is password-protected');
    this.name = 'PdfPasswordError';
  }
}

export class PdfSignatureError extends Error {
  constructor() {
    super('PDF contains digital signatures that cannot be modified');
    this.name = 'PdfSignatureError';
  }
}
