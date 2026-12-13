const baseUrl = (process.env.BASE_URL || 'http://127.0.0.1:18080').replace(/\/+$/, '');
const prefix = new URL(baseUrl).pathname.replace(/\/+$/, '');

// Keep the mock API fixtures identical for root and reverse-proxied deployments.
function apiUrl(request) {
  const url = new URL(request.url());
  if (!url.pathname.startsWith(`${prefix}/api/`)) {
    throw new Error(`API request outside application path: ${url.pathname}`);
  }
  url.pathname = url.pathname.slice(prefix.length);
  return url;
}

module.exports = { baseUrl, apiUrl };
