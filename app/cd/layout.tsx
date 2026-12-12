import type { Metadata } from 'next'
import './cd.css'

export const metadata: Metadata = { title: 'IELTS mock · Ilmify', robots: { index: false, follow: false } }

export default function CdLayout({ children }: { children: React.ReactNode }) {
  return children
}
