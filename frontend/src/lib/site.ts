/** Facts about the project and about who runs this copy of it. */
export const REPO = "https://github.com/Deepnar/weft";
export const ISSUES = `${REPO}/issues/new/choose`;
export const PRIVATE_REPORT = `${REPO}/security/advisories/new`;

/** Set by whoever hosts the site; the legal pages name them. */
export const OPERATOR = process.env.NEXT_PUBLIC_OPERATOR || null;
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || null;
/** Who stores the data and where, such as "Vercel and Neon, in the United States". */
export const HOSTS = process.env.NEXT_PUBLIC_HOSTS || null;
/** Who carries the emails, such as "Brevo, in France". Empty where none are sent. */
export const MAILER = process.env.NEXT_PUBLIC_MAILER || null;
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const HELP_PAGES = [
  { label: "Guide", href: "/guide" },
  { label: "Questions", href: "/questions" },
  { label: "Limits", href: "/limits" },
  { label: "Run it yourself", href: "/install" },
  { label: "What's new", href: "/news" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

export const LEGAL_PAGES = [
  { label: "Privacy", href: "/privacy" },
  { label: "Cookies", href: "/cookies" },
  { label: "Terms", href: "/terms" },
  { label: "Security", href: "/security" },
  { label: "Accessibility", href: "/accessibility" },
];
