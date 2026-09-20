export async function validatePdfBinary(buffer: ArrayBuffer): Promise<void> {
  const header = new Uint8Array(buffer.slice(0, 5));
  const magic = String.fromCharCode(...header);
  if (!magic.startsWith('%PDF')) {
    throw new Error('Not a valid PDF file');
  }

  const text = new TextDecoder('latin1').decode(buffer.slice(0, 1024));
  if (/\/Encrypt\b/.test(text)) {
    throw new Error('PDF is password-protected or encrypted');
  }
}

export async function loadPdfDocument(source: string | ArrayBuffer): Promise<ArrayBuffer> {
  let buffer: ArrayBuffer;

  if (typeof source === 'string') {
    const response = await fetch(source);
    if (!response.ok) throw new Error(`Failed to fetch PDF: ${response.statusText}`);
    buffer = await response.arrayBuffer();
  } else {
    buffer = source;
  }

  await validatePdfBinary(buffer);
  return buffer;
}
