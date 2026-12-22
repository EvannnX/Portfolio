/**
 * _headers also puts its one-day cache on "not found" answers. While a deploy is still spreading,
 * a new file can be missing for a moment, and a browser that kept that answer would stay broken for a day.
 */
export function withoutCachedErrors(response) {
  if (response.status < 400) return response;
  const headers = new Headers(response.headers);
  headers.set('cache-control', 'no-store');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
