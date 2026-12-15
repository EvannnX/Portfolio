import { isUnchanged, withRange } from './range.mjs';
import mediaSizes from './media-sizes.json';

// Only video and audio come through here (see run_worker_first in wrangler.jsonc);
// every other file is served straight from Cloudflare's static storage.
export default {
  async fetch(request, env) {
    // Ask storage for the plain, complete file: conditional or ranged answers cannot be cut.
    const response = await env.ASSETS.fetch(new Request(request.url, { method: request.method }));
    if (isUnchanged(request.headers, response)) {
      await response.body?.cancel();
      return new Response(null, { status: 304, headers: response.headers });
    }
    const path = decodeURIComponent(new URL(request.url).pathname);
    return withRange(response, request.headers.get('range'), mediaSizes[path]);
  },
};
