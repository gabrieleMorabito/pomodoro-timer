const githubUrl = 'https://github.com/gabrieleMorabito';
const footerEmailIconSrc = 'https://cdn.lordicon.com/vpbspaec.json';
const footerLinkedinIconSrc = 'https://cdn.lordicon.com/qgebwute.json';
const footerIconColors =
  'primary:#eef8ff,secondary:#8af0ff,tertiary:#49d6ff,quaternary:#d8ffef';
const env = import.meta.env as Record<string, string | undefined>;

const normalizeExternalUrl = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
};

const contactEmail = env.VITE_CONTACT_EMAIL?.trim() ?? '';
const linkedinUrl = normalizeExternalUrl(env.VITE_LINKEDIN_URL ?? '');
const normalizeVersion = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return 'v0.1.1-alpha';
  return trimmed.startsWith('v') ? trimmed : `v${trimmed}`;
};
const appVersion = normalizeVersion(env.VITE_APP_VERSION ?? '0.1.1-alpha');

type FooterIconKind = 'email' | 'linkedin';

const FooterAnimatedIcon = ({ kind }: { kind: FooterIconKind }) => {
  const src = kind === 'email' ? footerEmailIconSrc : footerLinkedinIconSrc;
  const targetClass = kind === 'email' ? 'footer-icon-link--email' : 'footer-icon-link--linkedin';

  return (
    <span className="footer-icon-media" aria-hidden="true">
      <lord-icon
        src={src}
        trigger="hover"
        target={`.${targetClass}`}
        colors={footerIconColors}
        stroke="bold"
      />
    </span>
  );
};

const Footer = () => {
  const mailHref = contactEmail ? `mailto:${contactEmail}` : '';
  const hasLinkedin = Boolean(linkedinUrl);

  return (
    <footer className="app-footer" aria-label="Credits and contacts">
      <div className="footer-shell">
        {mailHref ? (
          <a className="footer-icon-link footer-icon-link--email" href={mailHref} aria-label="Email">
            <FooterAnimatedIcon kind="email" />
          </a>
        ) : (
          <span
            className="footer-icon-link footer-icon-link--email disabled"
            aria-hidden="true"
            title="Set VITE_CONTACT_EMAIL to enable email link."
          >
            <FooterAnimatedIcon kind="email" />
          </span>
        )}

        <p className="footer-credit">
          <span className="footer-version" aria-label={`Version ${appVersion}`}>
            {appVersion}
          </span>{' '}
          {'|'}{' '}
          Made during the night by{' '}
          <a href={githubUrl} target="_blank" rel="noreferrer">
            Funkylized/Gabriele Morabito
          </a>
        </p>

        {hasLinkedin ? (
          <a
            className="footer-icon-link footer-icon-link--linkedin"
            href={linkedinUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="LinkedIn"
          >
            <FooterAnimatedIcon kind="linkedin" />
          </a>
        ) : (
          <span
            className="footer-icon-link footer-icon-link--linkedin disabled"
            aria-hidden="true"
            title="Set VITE_LINKEDIN_URL to enable LinkedIn link."
          >
            <FooterAnimatedIcon kind="linkedin" />
          </span>
        )}
      </div>
    </footer>
  );
};

export default Footer;
