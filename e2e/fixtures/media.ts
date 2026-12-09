import type { Page } from '@playwright/test';
import { MEDIA_ORIGIN, mediaToApi } from '../harness.js';

/**
 * Uploaded images are published under an https origin that does not resolve: answer those requests with the API's local
 * storage. GET serves the stored file; PUT (the browser upload of the dashboard) and the CORS preflight are handled too.
 */
export async function serveMedia(page: Page): Promise<void> {
  await page.route(`${MEDIA_ORIGIN}/**`, async (route) => {
    const request = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT, OPTIONS', 'access-control-allow-headers': '*' };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    const upload = request.method() === 'PUT';
    const response = await fetch(mediaToApi(request.url()), {
      method: request.method(),
      headers: upload ? { 'content-type': request.headers()['content-type'] ?? 'application/octet-stream' } : undefined,
      body: upload ? new Uint8Array(request.postDataBuffer() ?? Buffer.alloc(0)) : undefined,
    });
    await route.fulfill({
      status: response.status,
      headers: { ...cors, 'content-type': response.headers.get('content-type') ?? 'application/octet-stream' },
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
}
