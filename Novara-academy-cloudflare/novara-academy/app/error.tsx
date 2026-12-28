'use client';
import {Broken} from './broken';

export default function PageError({error}: {error: Error}) {
  return <Broken error={error} />;
}
