import { Flute } from './flute';
// one flute for the whole site, started by the first click (browsers only allow sound after a gesture)
export const flute = typeof window !== 'undefined' ? new Flute() : (null as unknown as Flute);
