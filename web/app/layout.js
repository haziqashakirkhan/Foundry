import { Inter, Instrument_Serif } from 'next/font/google'
import './globals.css'

const ui = Inter({ subsets: ['latin'], variable: '--ui' })
const display = Instrument_Serif({ subsets: ['latin'], weight: '400', variable: '--display' })

export const metadata = {
  title: 'Foundry: AI Startup Strategy Advisor',
  description: 'A team of AI agents that turns a startup idea into an investor-ready strategy.',
}
export const viewport = { themeColor: '#090b10', colorScheme: 'dark' }

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${ui.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  )
}
