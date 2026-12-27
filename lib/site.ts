/** Where the site lives: links in share images, the sitemap and canonical URLs. */
export function siteUrl(): URL {
  const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  if (SITE_URL) return new URL(SITE_URL);
  // Set by Vercel, without the protocol.
  if (VERCEL_PROJECT_PRODUCTION_URL)
    return new URL(`https://${VERCEL_PROJECT_PRODUCTION_URL}`);
  return new URL("http://localhost:3000");
}

/** How to reach the person behind the site. Shown on every page. */
export const CONTACT = {
  github: "https://github.com/piyushsingh123098",
  linkedin: "https://www.linkedin.com/in/buildwithpiyush",
  code: "https://github.com/piyushsingh123098/tribunal",
};
