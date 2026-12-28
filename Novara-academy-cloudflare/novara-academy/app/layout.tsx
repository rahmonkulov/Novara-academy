import type {Metadata} from 'next';
import './globals.css';
import './site.css';
import './community.css';
import {BRAND} from './brand';

const description = 'Admission rates, real prices, aid for international students and this year’s deadlines, from official data. For students applying from anywhere.';

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.url),
  title: `${BRAND.name} — ${BRAND.tagline}`,
  description,
  icons: {icon: '/favicon.svg', shortcut: '/favicon.svg'},
  openGraph: {type: 'website', siteName: BRAND.name, title: 'Every light is a university', description, images: [{url: '/share.jpg', width: 1200, height: 630}]},
  twitter: {card: 'summary_large_image'},
};

// Runs before anything is drawn, so a page never flashes white for a student who uses the dark theme.
const THEME = `try{if(localStorage.getItem('novara-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/schibsted-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <script dangerouslySetInnerHTML={{__html: THEME}} />
      </head>
      <body>{children}</body>
    </html>
  );
}
