'use client';
import {Broken} from './broken';
import './globals.css';
import './site.css';

// When not even the frame of the page could be drawn.
export default function GlobalError({error}: {error: Error}) {
  return (
    <html lang="en">
      <body><Broken error={error} /></body>
    </html>
  );
}
