import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import type { FC, ReactNode } from 'react';
import Footer from '@/components/molecules/Footer';
import Navbar from '@/components/molecules/Navbar';
import './globals.css';

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('chesscom-theme');if(!t){t='chesscom-light';}document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

const inter = Inter({ subsets: ['latin'] });

const GITHUB = 'https://github.com/hieudoanm/companion.chess.com';
const PROFILE = 'https://www.chess.com/member/RedEyesDarknessMetalDrago';
const BASE =
  process.env.NODE_ENV === 'production' ? '/companion.chess.com' : '';
// next/image with unoptimized does not apply basePath — mirror next.config.ts.
const LOGO =
  process.env.NODE_ENV === 'production'
    ? '/companion.chess.com/logo.svg'
    : '/logo.svg';

const NAV_LINKS = [
  { label: 'Apps', href: '/apps/' },
  { label: 'Visualisations', href: '/visualisation/' },
  { label: 'Blog', href: '/blog/' },
  { label: 'Downloads', href: '/downloads/' },
];

const DESCRIPTION =
  'A personal chess hub — live stats, rivalries, and records against titled players, scraped from public chess.com data and served as a static site. Plus the Chess.com Companion browser extension, which unlocks Chess.com premium features via Lichess.';

export const metadata: Metadata = {
  metadataBase: new URL('https://hieudoanm.github.io/companion.chess.com/'),
  title: {
    default: 'Chess.com Companion — personal chess stats & mini-apps',
    template: '%s — Chess.com Companion',
  },
  description: DESCRIPTION,
  keywords: [
    'chess',
    'chess.com',
    'lichess',
    'chess statistics',
    'chess rivalries',
    'chess mini-apps',
    'browser extension',
  ],
  authors: [{ name: 'Hieu Doan', url: PROFILE }],
  category: 'personal',
  openGraph: {
    siteName: 'Chess.com Companion',
    type: 'website',
    title: 'Chess.com Companion — personal chess stats & mini-apps',
    description: DESCRIPTION,
    url: 'https://hieudoanm.github.io/companion.chess.com/',
    images: ['/og.png'],
  },
  twitter: { card: 'summary_large_image', images: ['/og.png'] },
  icons: {
    icon: [
      { url: `${BASE}/favicon.ico`, sizes: 'any' },
      { url: `${BASE}/favicon.svg`, type: 'image/svg+xml' },
    ],
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      name: 'Chess.com Companion',
      url: 'https://hieudoanm.github.io/companion.chess.com/',
      description: DESCRIPTION,
    },
    {
      '@type': 'Person',
      name: 'Hieu Doan',
      alternateName: 'RedEyesDarknessMetalDrago',
      url: PROFILE,
    },
    {
      '@type': 'WebApplication',
      name: 'Chess.com Companion',
      applicationCategory: 'BrowserApplication',
      operatingSystem: 'Chrome, Edge, Firefox',
      description:
        'Open-source browser extension that replaces Chess.com premium features with free Lichess.org alternatives.',
      codeRepository: 'https://github.com/hieudoanm/companion.chess.com',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    },
  ],
};

interface RootLayoutProps {
  children: ReactNode;
}

const RootLayout: FC<RootLayoutProps> = ({ children }) => (
  <html
    lang="en"
    data-theme="chesscom-light"
    suppressHydrationWarning
    className={`scroll-smooth antialiased motion-reduce:scroll-auto ${inter.className}`}>
    <body
      suppressHydrationWarning
      className="bg-base-100 text-base-content m-0 leading-relaxed">
      <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <Navbar
        name="Chess.com Companion"
        logoSrc={LOGO}
        links={NAV_LINKS}
        githubUrl={GITHUB}
      />
      {children}
      <Footer
        name="Chess.com Companion"
        tagline="Personal chess stats · MIT licensed"
        githubUrl={GITHUB}
      />
    </body>
  </html>
);

export default RootLayout;
