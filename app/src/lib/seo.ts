type SeoPayload = {
  title: string;
  description: string;
  path?: string;
  robots?: string;
  type?: 'website' | 'article';
  includeStructuredData?: boolean;
};

const defaultRobots = 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1';
const defaultImagePath = '/icons/og-image.png';
const siteName = 'Temporal Horizon';
const githubUrl = 'https://github.com/gabrieleMorabito';
const creatorName = 'Gabriele Morabito';

const normalizeUrl = (value: string) => value.replace(/\/+$/, '');

const getSiteUrl = () => {
  const envValue = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim();
  if (envValue) return normalizeUrl(envValue);
  if (typeof window !== 'undefined' && window.location.origin) return normalizeUrl(window.location.origin);
  return 'https://example.com';
};

const getAbsoluteUrl = (path: string) => {
  const base = getSiteUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
};

const upsertMeta = (kind: 'name' | 'property', key: string, content: string) => {
  let tag = document.head.querySelector(`meta[${kind}="${key}"]`) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(kind, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
};

const upsertLink = (rel: string, href: string) => {
  let link = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', rel);
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
};

const upsertStructuredData = (siteUrl: string) => {
  const envLinkedin = (import.meta.env.VITE_LINKEDIN_URL as string | undefined)?.trim() ?? '';
  const linkedinUrl = envLinkedin
    ? (envLinkedin.startsWith('http://') || envLinkedin.startsWith('https://') ? envLinkedin : `https://${envLinkedin}`)
    : '';

  const data = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: siteUrl,
      inLanguage: 'en',
      description: 'Free pomodoro timer (tomato timer) with task priorities and session stats.',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: siteName,
      applicationCategory: 'ProductivityApplication',
      operatingSystem: 'Web',
      isAccessibleForFree: true,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      creator: {
        '@type': 'Person',
        name: creatorName,
      },
      url: siteUrl,
      description: 'Free pomodoro timer web app for focus sessions, tasks, and stats export.',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: creatorName,
      alternateName: 'Funkylized',
      sameAs: [githubUrl, ...(linkedinUrl ? [linkedinUrl] : [])],
    },
  ];

  let script = document.head.querySelector('#seo-jsonld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'seo-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.text = JSON.stringify(data);
};

export const applySeo = ({
  title,
  description,
  path = '/',
  robots = defaultRobots,
  type = 'website',
  includeStructuredData = true,
}: SeoPayload) => {
  const siteUrl = getSiteUrl();
  const canonicalUrl = getAbsoluteUrl(path);
  const imageUrl = getAbsoluteUrl(defaultImagePath);

  document.title = title;
  upsertMeta('name', 'description', description);
  upsertMeta('name', 'robots', robots);
  upsertMeta('name', 'googlebot', robots);
  upsertMeta('name', 'author', `${creatorName} (Funkylized)`);
  upsertMeta('name', 'application-name', siteName);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:type', type);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:site_name', siteName);
  upsertMeta('property', 'og:image', imageUrl);
  upsertMeta('property', 'og:image:alt', 'Temporal Horizon app preview');
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);
  upsertMeta('name', 'twitter:image', imageUrl);
  upsertMeta('name', 'twitter:image:alt', 'Temporal Horizon app preview');
  upsertLink('canonical', canonicalUrl);
  if (includeStructuredData) {
    upsertStructuredData(siteUrl);
  }
};
