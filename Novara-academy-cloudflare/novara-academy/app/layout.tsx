import type {Metadata, Viewport} from 'next';
import './globals.css';
import './site.css';
import './community.css';
import './hub.css';
import {BRAND} from './brand';

const description = 'Admission rates, real prices, aid for international students and this year’s deadlines, from official data. For students applying from anywhere.';

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.url),
  title: `${BRAND.name} — ${BRAND.tagline}`,
  description,
  icons: {icon: '/favicon.svg', shortcut: '/favicon.svg', apple: '/icon-180.png'},
  manifest: '/manifest.webmanifest',
  appleWebApp: {capable: true, title: 'Novara', statusBarStyle: 'default'},
  openGraph: {type: 'website', siteName: BRAND.name, title: 'Every light is a university', description, images: [{url: '/share.jpg', width: 1200, height: 630}]},
  twitter: {card: 'summary_large_image'},
};

// The page goes to the edges of a phone: the bars at the bottom leave room for its round corners, and the body for its
// notch when it lies on the side (hub.css). With the keyboard open the page gets smaller, so nothing hides behind it.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: [{media: '(prefers-color-scheme: light)', color: '#ffffff'}, {media: '(prefers-color-scheme: dark)', color: '#081a30'}],
};

// Runs before anything is drawn, so a page never flashes white for a student who uses the dark theme, and lists of posts
// look at once as they were chosen. It also listens to Back and Forward before the framework does, because the community
// answers them itself (community/hub/hub.tsx).
const START = `try{var c=document.documentElement.classList;if(localStorage.getItem('novara-theme')==='dark')c.add('dark');if(localStorage.getItem('novara-view')==='compact')c.add('compact')}catch(e){}addEventListener('popstate',function(e){if(window.novaraBack)novaraBack(e)})`;

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/schibsted-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <script dangerouslySetInnerHTML={{__html: START}} />
      </head>
      <body>{children}</body>
    </html>
  );
}
