/** Where the site lives: links in share images, the sitemap and canonical URLs. */
export function siteUrl(): URL {
  const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  if (SITE_URL) return new URL(SITE_URL);
  // Set by Vercel, without the protocol.
  if (VERCEL_PROJECT_PRODUCTION_URL)
    return new URL(`https://${VERCEL_PROJECT_PRODUCTION_URL}`);
  return new URL("http://localhost:3000");
}
