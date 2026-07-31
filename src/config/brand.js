/**
 * Brand config — определяется по hostname.
 *
 * citex.uz       → CiteX (новый бренд)
 * inlibrary.sbs  → InScience (старый, оставляем как было)
 * localhost      → CiteX (для dev)
 */

const HOST = typeof window !== 'undefined' ? window.location.hostname : ''
const IS_CITEX = HOST.includes('citex') || HOST.includes('localhost')

export const BRAND = IS_CITEX
  ? {
      name: 'CiteX',
      shortName: 'CiteX',
      initials: 'Cx',
      domain: 'citex.uz',
      origin: 'https://citex.uz',
      email: 'info@citex.uz',
      telegram: 'https://t.me/citex_uz',
      instagram: 'https://instagram.com/citex.uz',
      facebook: 'https://facebook.com/citex.uz',
      logo: '/citex-logo.png',
      logoSvg: '',
      ogImage: '/citex-og.png',
      faviconPath: '/citex-icon-32.png',
      tagline: {
        ru: 'Сервис цитирования и поиска научных работ',
        uz: 'Iqtibos olish va ilmiy ishlar qidirish xizmati',
      },
    }
  : {
      // Legacy InScience branding for inlibrary.sbs
      name: 'InScience',
      shortName: 'InScience',
      initials: 'Sc',
      domain: 'inlibrary.sbs',
      origin: 'https://inlibrary.sbs',
      email: 'info@inscience.uz',
      telegram: 'https://t.me/inlibrary_uz',
      instagram: 'https://instagram.com/inlibrary.uz',
      facebook: 'https://facebook.com/inlibrary.uz',
      logo: '/android-chrome-192x192.png',
      logoSvg: '',
      ogImage: '/android-chrome-192x192.png',
      faviconPath: '/favicon-32x32.png',
      tagline: {
        ru: 'Научная цифровая библиотека Узбекистана',
        uz: 'O\'zbekiston ilmiy raqamli kutubxonasi',
      },
    }

export default BRAND
