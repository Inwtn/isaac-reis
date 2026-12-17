import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Isaac Almeida, a film in fifteen shots',
  description: 'Portfolio of Isaac Almeida, software engineer: ERP modules, integrations, automation and experiments, told as one continuous take through a sumi-e valley.',
};
export const viewport: Viewport = { themeColor: '#141210', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><head><link rel="stylesheet" href="fonts.css" /></head><body>{children}</body></html>;
}
