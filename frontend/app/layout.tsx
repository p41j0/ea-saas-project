import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: 'EA SaaS Marketplace - Platform Trading EA Profesional',
  description: 'Jual, beli, dan kelola Expert Advisor (EA) MetaTrader dengan lisensi tervalidasi, backtest analitik, dan broker referral.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  openGraph: {
    title: 'EA SaaS Marketplace',
    description: 'Platform SaaS untuk katalog EA, ranking global, analitik backtest, dan broker referral.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={inter.variable}>
      <head>
        <link rel="icon" href="/favicon.ico" />
        <meta name="theme-color" content="#ffffff" />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}