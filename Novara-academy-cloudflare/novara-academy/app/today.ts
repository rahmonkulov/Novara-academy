'use client';
import {useEffect, useState} from 'react';
import {localDay} from './deadlines';

// The server draws the page with its own date. In the browser it becomes the visitor's date, also when the page
// stays open past midnight.
export function useToday(atRequest: string): string {
  const [today, setToday] = useState(atRequest);
  useEffect(() => {
    const look = () => setToday(localDay(new Date()));
    look();
    const timer = setInterval(look, 60_000);
    return () => clearInterval(timer);
  }, []);
  return today;
}
