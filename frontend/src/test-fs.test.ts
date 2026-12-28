import { it, expect } from 'vitest';

it('can import fs', async () => {
  try {
    const fs = await import('fs');
    console.log('fs imported:', typeof fs.readFileSync);
    const data = fs.readFileSync('/Users/ildarurazbahtin/РАБОЧАЯ/Project/JAVA/SchoolPoint-Monorepo/frontend/src/features/pdf-form/assets/fonts/PT-Sans-Regular.ttf');
    console.log('data length:', data.length);
    expect(data.length).toBeGreaterThan(0);
  } catch (err) {
    console.log('fs import error:', err);
    throw err;
  }
});
