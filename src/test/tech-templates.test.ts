import { beforeEach, describe, expect, it } from 'vitest';
import { storage } from '../legacy/utils/storage';
import { availableDocumentStyles } from '../legacy/utils/techTemplates';
import { exportTemplatePDF } from '../legacy/utils/templatePdfExport';
import { techCompany, techCustomer, techProducts, techQuotation } from './fixtures/tech-document';

describe('Tech document integration', () => {
  beforeEach(() => localStorage.clear());

  it('adds all five presets to an existing library without replacing its default or customization', () => {
    storage.saveTemplates([{ id: 'owner-design', name: 'Owner design', isDefault: true, themeId: 'professional_corporate', createdAt: '2025-01-01', updatedAt: '2025-01-01' }]);
    const templates = storage.getTemplates();
    expect(templates.map(t => t.id)).toEqual(['owner-design', 'tpl_tech_slate_a4', 'tpl_tech_mono_a4', 'tpl_tech_slate_a5', 'tpl_tech_mono_a5', 'tpl_tech_pos']);
    expect(templates.find(t => t.isDefault)?.id).toBe('owner-design');
    expect(templates[0]?.name).toBe('Owner design');
    expect(storage.getTemplates()).toHaveLength(6);
  });

  it('preserves saved theme edits and does not resurrect a deleted preset on reload', () => {
    const templates = storage.getTemplates();
    const edited = templates.map(t => t.id === 'tpl_tech_slate_a4' ? { ...t, name: 'My modern invoice' } : t).filter(t => t.id !== 'tpl_tech_mono_a5');
    storage.saveTemplates(edited);
    const loaded = storage.getTemplates();
    expect(loaded.find(t => t.id === 'tpl_tech_slate_a4')?.name).toBe('My modern invoice');
    expect(loaded.some(t => t.id === 'tpl_tech_mono_a5')).toBe(false);
  });

  it('offers Tech POS only for receipt formats and keeps modern paper styles separate', () => {
    expect(availableDocumentStyles('tech_receipt').map(t => t.id)).toEqual(['tech_pos']);
    expect(availableDocumentStyles('tech_corporate').map(t => t.id)).toEqual(['tech_slate', 'tech_monochrome']);
    expect(availableDocumentStyles('professional_corporate').some(t => t.id === 'tech_monochrome')).toBe(true);
    expect(availableDocumentStyles('tech_a5').some(t => t.id === 'tech_pos')).toBe(false);
  });

  it('exports each new preset using actual product amounts without changing source records', async () => {
    const before = JSON.stringify(techQuotation);
    const templates = storage.getTemplates().filter(t => t.id.startsWith('tpl_tech_'));
    for (const template of templates) {
      const blob = await exportTemplatePDF(template, techCompany, techCustomer, techQuotation, techProducts, 'quotation', undefined, 'exclusive', { returnBlob: true });
      expect(blob).toBeInstanceOf(Blob);
      if (!(blob instanceof Blob)) throw new Error('PDF was not returned');
      expect(blob.size).toBeGreaterThan(1000);
      expect(blob.type).toBe('application/pdf');
    }
    expect(JSON.stringify(techQuotation)).toBe(before);
    expect(techQuotation.grandTotal).toBe(4720);
  });
});