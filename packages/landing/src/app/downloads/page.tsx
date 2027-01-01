import type { Metadata } from 'next';
import type { FC } from 'react';
import { PiBrowser, PiGoogleChromeLogo } from 'react-icons/pi';
import { FaFirefox, FaSafari } from 'react-icons/fa';
import DownloadsTemplate from '@/components/templates/DownloadsTemplate';
import type { DownloadCell } from '@/components/templates/DownloadsTemplate';

export const metadata: Metadata = {
  title: 'Downloads',
  description:
    'Download Chess.com Companion — the browser extension that replaces Chess.com premium features with free Lichess.org alternatives — for Chromium and Firefox.',
  alternates: { canonical: '/downloads/' },
};

const REPO = 'https://github.com/hieudoanm/companion.chess.com';
const RELEASES = `${REPO}/releases/latest/download`;
const RELEASE_PAGE = `${REPO}/releases/latest`;
const CELLS: DownloadCell[] = [
  {
    name: 'Chromium',
    icon: PiGoogleChromeLogo,
    desc: 'Chrome, Edge, Brave, Arc — Manifest V3 build.',
    assets: [
      {
        label: '.crx',
        href: `${RELEASES}/@companion.chess.com/browser-v3.crx`,
      },
      {
        label: '.zip',
        href: `${RELEASES}/@companion.chess.com/browser-v3.zip`,
      },
    ],
  },
  {
    name: 'Firefox',
    icon: FaFirefox,
    desc: 'Firefox and other WebExtensions-compatible browsers — Manifest V2 build.',
    assets: [
      {
        label: '.xpi',
        href: `${RELEASES}/@companion.chess.com/browser-v2.xpi`,
      },
      {
        label: '.zip',
        href: `${RELEASES}/@companion.chess.com/browser-v2.zip`,
      },
    ],
  },
  {
    name: 'Safari',
    icon: FaSafari,
    desc: 'Safari — WebExtension build for macOS.',
    assets: [
      {
        label: '.zip',
        href: `${RELEASES}/@companion.chess.com/browser-safari.zip`,
      },
    ],
  },
];

const Downloads: FC = () => (
  <DownloadsTemplate
    title="Download Chess.com Companion"
    tagline="An open-source browser extension that replaces Chess.com premium features — game review, puzzles, opening explorer, insights — with free Lichess.org alternatives."
    releaseUrl={RELEASE_PAGE}
    sections={[
      {
        icon: PiBrowser,
        title: 'Browsers Extensions',
        cells: CELLS,
        dropdown: true,
      },
    ]}
  />
);

export default Downloads;
