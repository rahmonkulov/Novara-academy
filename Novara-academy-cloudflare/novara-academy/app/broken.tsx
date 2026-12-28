'use client';
import {useEffect, useState} from 'react';

// What people see when a page fails. The usual reason is harmless: the page was open while a new version of the site
// went online, and it asks for a file of the old one. Then loading it again once is all it needs.
const STALE = /dynamically imported module|importing a module script|loading (css )?chunk|unable to preload/i;
const KEY = 'novara-again';
const ONCE_IN = 20_000;

export function Broken({error}: {error: Error}) {
  const [waiting, setWaiting] = useState(() => STALE.test(error.message));
  useEffect(() => {
    if (!STALE.test(error.message)) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY)) < ONCE_IN) return setWaiting(false); // it did not help just now
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return setWaiting(false);
    }
    window.location.reload();
  }, [error]);
  if (waiting) return <main className="broken" aria-busy="true" />;
  return (
    <main className="broken">
      <h1>This page did not load</h1>
      <p>Something went wrong on our side. Loading it again usually helps.</p>
      <p><button type="button" className="primary" onClick={() => window.location.reload()}>Load it again</button> <a className="secondary" href="/">Go to the first page</a></p>
    </main>
  );
}
