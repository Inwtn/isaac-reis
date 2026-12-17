'use client';
import { useEffect, useState } from 'react';
import { flag } from '@/lib/tune';
import { hasShippedKeyframes } from './theatre';
import dynamic from 'next/dynamic';

const Tuner = dynamic(() => import('./Tuner'), { ssr: false });

/** Loads the dev panels only when asked for in the URL; Theatre also runs when keyframes were shipped. */
export function DevTools() {
  const [tuneOn, setTune] = useState(false);
  useEffect(() => {
    setTune(flag('tune'));
    if (flag('studio') || hasShippedKeyframes()) import('./theatre').then((m) => m.startTheatre());
    if (flag('studio')) import('@theatre/studio').then((s) => s.default.initialize());
  }, []);
  return tuneOn ? <Tuner /> : null;
}
