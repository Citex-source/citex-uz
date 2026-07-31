import useDocumentMeta from '../utils/useDocumentMeta'
import { HeroSection } from '../components/home/HeroSection'
import { StatisticsSection } from '../components/home/StatisticsSection'
import { ToolsSection } from '../components/home/ToolsSection'
import { PricingSection } from '../components/home/PricingSection'

export default function HomePage() {
  useDocumentMeta({
    title: 'CiteX — Научная Электронная Библиотека',
    description: 'CiteX — электронная библиотека научных статей. AI-ассистент, инструменты для исследователей.',
    keywords: 'научные статьи, электронная библиотека, CiteX, AI-ассистент',
  })

  return (
    <>
      <HeroSection />
      <StatisticsSection />
      <ToolsSection />
      <PricingSection />
    </>
  )
}
