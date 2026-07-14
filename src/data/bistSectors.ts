export const getSectorForSymbol = (symbol: string): string => {
  const s = symbol.replace('.IS', '').toUpperCase();
  
  if (['AKBNK', 'GARAN', 'ISCTR', 'YKBNK', 'VAKBN', 'HALKB', 'QNBFB', 'SKBNK', 'TSKB', 'ALBRK', 'ICBCT', 'KLNMA'].includes(s)) return 'Bankacılık';
  if (['KCHOL', 'SAHOL', 'SISE', 'DOHOL', 'ALARK', 'TKFEN', 'ENKAI', 'AGHOL', 'GOHOL', 'NTHOL', 'INVEO', 'GLYHO'].includes(s)) return 'Holding & Yatırım';
  if (['THYAO', 'PGSUS', 'TAVHL', 'CLEBI', 'DOCO'].includes(s)) return 'Ulaştırma & Havacılık';
  if (['TUPRS', 'ASTOR', 'ENJSA', 'GESAN', 'GWIND', 'AKSEN', 'ODAS', 'ZOREN', 'CANTE', 'ALFAS', 'SMRTG', 'EUPWR', 'AYDEM', 'CWENE', 'KARYE', 'MAGEN', 'NATEN', 'NTGAZ', 'HUNER', 'BIOEN'].includes(s)) return 'Enerji';
  if (['FROTO', 'TOASO', 'DOAS', 'KARSN', 'TTRAK', 'ASUZU', 'OTKAR', 'TMSN'].includes(s)) return 'Otomotiv';
  if (['BIMAS', 'MGROS', 'SOKM', 'TKNSA', 'CRFSA', 'BIZIM'].includes(s)) return 'Perakende & Ticaret';
  if (['EREGL', 'KRDMD', 'KRDMA', 'KRDMB', 'CEMTS', 'IZMDC', 'KCAER', 'BMSCH', 'YUCAS', 'KORDS', 'BRSAN'].includes(s)) return 'Demir Çelik & Metal';
  if (['TCELL', 'TTKOM', 'ASELS', 'MIATK', 'KONTR', 'KFEIN', 'ARDYZ', 'LOGO', 'NETAS', 'INDES', 'SMART', 'VBTYZ', 'PAPIL', 'ESCOM', 'FONET', 'LINK', 'PKART'].includes(s)) return 'İletişim & Teknoloji';
  if (['CCOLA', 'AEFES', 'ULKER', 'TATGD', 'TUKAS', 'PETUN', 'PNSUT', 'KNFRT', 'FADIL', 'KTSKR', 'ULUUN', 'YAYLA', 'PENGD', 'VANGD', 'KUVVA'].includes(s)) return 'Gıda & İçecek';
  if (['AKCNS', 'CIMSA', 'OYAKC', 'BTCIM', 'BUCIM', 'GOLTS', 'AFYON', 'NIBAS', 'NUHCM', 'CMENT'].includes(s)) return 'Çimento & İnşaat';
  if (s.endsWith('GYO')) return 'Gayrimenkul (GYO)';
  if (['SASA', 'HEKTS', 'PETKM', 'AKSA', 'ALKIM', 'BAGFS', 'TRCAS', 'GUBRF', 'EGGUB'].includes(s)) return 'Kimya & Plastik';
  if (['ARCLK', 'VESBE', 'VESTL'].includes(s)) return 'Dayanıklı Tüketim';
  if (['KOZAL', 'KOZAA', 'IPMAT', 'PRKME'].includes(s)) return 'Madencilik';
  if (['ENSRI', 'MNDRS', 'KARTN', 'ALKA', 'PRKAB', 'TEZOL'].includes(s)) return 'Kağıt & Ambalaj';
  if (['MAVI', 'VAKKO', 'SUWEN', 'DERIM', 'YATAS'].includes(s)) return 'Tekstil & Giyim';
  if (['MPARK', 'LKMNH', 'SELEC', 'RTALB', 'DEVA', 'TRILC', 'GENIL', 'MEDTR'].includes(s)) return 'Sağlık & İlaç';
  
  return 'Diğer / Çeşitli';
};
