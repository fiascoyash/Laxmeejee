import { DEFAULT_TEMPLATE_SETTINGS, INVOICE_THEMES, STYLE_THEMES, type QuotationTemplate, type ThemeId } from '../types';

export function availableDocumentStyles(themeId: ThemeId) {
  const pos = INVOICE_THEMES[themeId].paperSize === 'pos';
  return Object.values(STYLE_THEMES).filter(style => {
    if (style.id === 'tech_pos') return pos;
    if (themeId === 'tech_receipt') return false;
    if (style.id.startsWith('tech_')) return !pos;
    if (themeId.startsWith('tech_')) return false;
    return themeId === 'professional_corporate' ? style.id.startsWith('pc_') : !style.id.startsWith('pc_');
  });
}

/** Copy existing schemas/settings, never replace a merchant's saved design. */
export function addTechTemplates(templates: QuotationTemplate[]): QuotationTemplate[] {
  const now = new Date().toISOString();
  const presets = [
    { id: 'tpl_tech_slate_a4', name: 'Tech Slate · A4', base: 'professional_corporate', theme: 'tech_corporate', style: 'tech_slate' },
    { id: 'tpl_tech_mono_a4', name: 'Tech Monochrome · A4', base: 'professional_corporate', theme: 'tech_corporate', style: 'tech_monochrome' },
    { id: 'tpl_tech_slate_a5', name: 'Tech Slate · A5', base: 'a5_wholesale', theme: 'tech_a5', style: 'tech_slate' },
    { id: 'tpl_tech_mono_a5', name: 'Tech Monochrome · A5', base: 'a5_wholesale', theme: 'tech_a5', style: 'tech_monochrome' },
    { id: 'tpl_tech_pos', name: 'Tech POS · 80mm', base: 'pos_compact', theme: 'tech_receipt', style: 'tech_pos' },
  ] as const;
  const additions: QuotationTemplate[] = [];
  for (const preset of presets) {
    if (templates.some(template => template.id === preset.id)) continue;
    const base = templates.find(template => template.themeId === preset.base);
    const pos = preset.style === 'tech_pos';
    additions.push({
      ...base, id: preset.id, name: preset.name,
      description: pos ? 'Monochrome thermal receipt with two-line items and a bold total.' : 'White-paper business design with crisp dividers and a high-contrast total.',
      category: 'modern', themeId: preset.theme, isDefault: false, isPremium: false,
      libraryVersion: 1, createdAt: now, updatedAt: now,
      settings: {
        ...DEFAULT_TEMPLATE_SETTINGS, ...base?.settings,
        styleThemeId: preset.style, showGstin: true, showTax: true,
        showPaymentQr: true, showWatermark: false, headerAlignment: pos ? 'center' : 'left',
        globalDefaultFontSize: 12, typographyOverrides: {
          company_name: { id: 'company_name', color: STYLE_THEMES[preset.style].companyNameColor, usesGlobal: false, fontSize: pos ? 20 : 24, fontWeight: 700 },
          doc_title: { id: 'doc_title', color: STYLE_THEMES[preset.style].primaryColor, usesGlobal: false, fontSize: 16, fontWeight: 700 },
          grand_total_label: { id: 'grand_total_label', color: STYLE_THEMES[preset.style].headerTextColor, usesGlobal: false, fontSize: 16, fontWeight: 700 },
          grand_total_value: { id: 'grand_total_value', color: STYLE_THEMES[preset.style].headerTextColor, usesGlobal: false, fontSize: 18, fontWeight: 700 },
        },
      },
    });
  }
  return [...templates.map(template => ({ ...template, libraryVersion: 1 })), ...additions];
}