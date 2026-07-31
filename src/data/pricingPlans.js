export const CURRENCIES = {
  RUB: { code: 'RUB', symbol: '₽', locale: 'ru-RU', decimals: 0 },
  UZS: { code: 'UZS', symbol: 'сум', locale: 'ru-RU', decimals: 0 },
  USD: { code: 'USD', symbol: '$', locale: 'en-US', decimals: 2, prefix: '$' },
}

export const pricingPlans = [
  {
    id: 0, nameKey: 'pricing.free', tier: 'free',
    price: 0, priceYearly: 0,
    prices: { RUB: 0, UZS: 0, USD: 0 },
    pricesYearly: { RUB: 0, UZS: 0, USD: 0 },
    featureKeys: ['pricing.feat.inlibraryDb', 'pricing.feat.ai2perDay', 'pricing.feat.advancedSearch'],
    recommended: false,
  },
  {
    id: 2, nameKey: 'pricing.standard', tier: 'standard',
    price: 199000, priceYearly: 1990000,
    prices: { RUB: 1490, UZS: 199000, USD: 14.9 },
    pricesYearly: { RUB: 14900, UZS: 1990000, USD: 149 },
    featureKeys: ['pricing.feat.allFromFree', 'pricing.feat.uzDb', 'pricing.feat.ai30perDay', 'pricing.feat.downloadPdf'],
    recommended: false,
  },
  {
    id: 3, nameKey: 'pricing.pro', tier: 'pro',
    price: 288000, priceYearly: 2880000,
    prices: { RUB: 3900, UZS: 288000, USD: 39 },
    pricesYearly: { RUB: 39000, UZS: 2880000, USD: 390 },
    featureKeys: ['pricing.feat.allFromStandard', 'pricing.feat.worldDb', 'pricing.feat.aiUnlimited', 'pricing.feat.bibliographyExport'],
    recommended: true,
  },
  {
    id: 4, nameKey: 'pricing.premium', tier: 'premium',
    price: 412000, priceYearly: 4120000,
    prices: { RUB: 6900, UZS: 412000, USD: 69 },
    pricesYearly: { RUB: 69000, UZS: 4120000, USD: 690 },
    featureKeys: ['pricing.feat.allFromPro', 'pricing.feat.prioritySupport', 'pricing.feat.apiAccess'],
    recommended: false,
  },
]
