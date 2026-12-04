// @ts-nocheck -- original Hisaaboo code, type-checked loosely
import { QuotationTemplate, A4_WIDTH, A4_HEIGHT, A5_WIDTH, A5_HEIGHT, POS_WIDTH, CompanyProfile, TemplateCategory, INVOICE_THEMES, ThemeId } from '../types';
import { Check, Layout, Star, ChevronRight, Sparkles } from 'lucide-react';
import { DocumentRenderer } from './DocumentRenderer';
import { DEFAULT_TEMPLATE_SETTINGS } from '../types';

const CATEGORY_LABELS: Record<TemplateCategory, string> = {
  professional: 'Professional',
  gst: 'GST Focused',
  retail: 'Retail',
  modern: 'Modern',
  luxury: 'Luxury',
  specialty: 'Specialty',
};

const CATEGORY_COLORS: Record<TemplateCategory, string> = {
  professional: 'bg-slate-100 text-gray-700',
  gst: 'bg-green-100 text-green-700',
  retail: 'bg-orange-100 text-orange-700',
  modern: 'bg-slate-100 text-emerald-700',
  luxury: 'bg-amber-100 text-amber-700',
  specialty: 'bg-purple-100 text-purple-700',
};

interface Props {
  templates: QuotationTemplate[];
  selectedTemplateId: string | null;
  onSelect: (templateId: string) => void;
  onManageTemplates: () => void;
  companyProfile: CompanyProfile;
}

const MM_TO_PX = 3.7795275591;

export function TemplateSelection({
  templates,
  selectedTemplateId,
  onSelect,
  onManageTemplates,
  companyProfile,
}: Props) {

  return (
    <div className="max-w-5xl mx-auto">
      <div className="text-center mb-8">
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Select Quotation Template</h2>
        <p className="text-slate-500">Choose a template design for your quotation</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {templates.map(template => (
          <TemplateCard
            key={template.id}
            template={template}
            isSelected={selectedTemplateId === template.id}
            isDefault={template.isDefault || false}
            companyProfile={companyProfile}
            onClick={() => onSelect(template.id)}
          />
        ))}
      </div>

      {templates.length === 0 && (
        <div className="text-center py-12 bg-slate-50 rounded-lg border-2 border-dashed border-slate-300">
          <Layout className="w-12 h-12 mx-auto text-slate-400 mb-4" />
          <p className="text-slate-600 mb-4">No templates available</p>
          <button
            onClick={onManageTemplates}
            className="px-4 py-2 bg-emerald-600 text-white rounded-md hover:bg-emerald-700"
          >
            Create Template
          </button>
        </div>
      )}

      <div className="mt-8 flex justify-start">
        <button
          onClick={onManageTemplates}
          className="text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
        >
          Manage Templates <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function TemplateCard({
  template,
  isSelected,
  isDefault,
  companyProfile,
  onClick,
}: {
  template: QuotationTemplate;
  isSelected: boolean;
  isDefault: boolean;
  companyProfile: CompanyProfile;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`relative bg-white rounded-xl border-2 p-4 text-left transition-all hover:shadow-lg ${
        isSelected ? 'border-emerald-500 ring-2 ring-emerald-200' : template.isPremium ? 'border-amber-300 hover:border-amber-400' : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      {/* Category badge */}
      {template.category && (
        <div className="absolute top-2 left-2 flex gap-1">
          <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${CATEGORY_COLORS[template.category]}`}>
            {CATEGORY_LABELS[template.category]}
          </span>
          {template.isPremium && (
            <span className="px-2 py-0.5 text-xs rounded-full font-medium bg-amber-500 text-white flex items-center gap-0.5">
              <Sparkles className="w-2.5 h-2.5" /> Premium
            </span>
          )}
        </div>
      )}

      {/* Selection indicator */}
      {isSelected && (
        <div className="absolute top-2 right-2 w-6 h-6 bg-emerald-600 rounded-full flex items-center justify-center">
          <Check className="w-4 h-4 text-white" />
        </div>
      )}

      {/* Default badge */}
      {isDefault && !isSelected && !template.isPremium && (
        <div className="absolute top-2 right-2 px-2 py-0.5 bg-amber-100 text-amber-700 text-xs rounded-full flex items-center gap-1">
          <Star className="w-3 h-3" /> Default
        </div>
      )}

      {/* Mini preview */}
      <div className={`h-32 rounded-lg mb-3 overflow-hidden relative ${
        template.isPremium ? 'bg-gradient-to-br from-amber-50 to-yellow-50' : 'bg-slate-50'
      }`}>
        <MiniTemplatePreview template={template} companyProfile={companyProfile} />
      </div>

      {/* Template info */}
      <h3 className="font-semibold text-slate-800 truncate">{template.name}</h3>
      {template.description && (
        <p className="text-xs text-slate-500 line-clamp-2 mt-1">{template.description}</p>
      )}

      <div className="mt-2 text-xs text-slate-400">
        {(template.blocks || []).length} blocks
      </div>
    </button>
  );
}

// Mini preview component that handles different paper sizes
function MiniTemplatePreview({ template, companyProfile }: { template: QuotationTemplate; companyProfile: CompanyProfile }) {
  const themeId = (template as any).themeId as ThemeId | undefined;
  const theme = themeId ? INVOICE_THEMES[themeId] : null;

  // Get paper dimensions based on theme
  const getPaperDimensions = () => {
    if (!theme) return { width: A4_WIDTH, height: A4_HEIGHT };
    switch (theme.paperSize) {
      case 'a5':
        return { width: A5_WIDTH, height: A5_HEIGHT };
      case 'pos':
        return { width: POS_WIDTH, height: 150 };
      default:
        return { width: A4_WIDTH, height: A4_HEIGHT };
    }
  };
  const dims = getPaperDimensions();

  if (template.settings?.styleThemeId?.startsWith('tech_') && themeId) {
    const customer = { name: 'Aarav Enterprises', billingAddress: 'New Delhi, India', mobile: '', district: '', village: '' };
    const products = [{ id: 'preview', name: 'Business services', hsnSacCode: '9983', gstPercent: 18, quantity: 2, unitPrice: 1500 }];
    const quotation = { id: 'preview', quotationNumber: 'QT-2026-001', date: '2026-12-03', customer, products,
      totalAmount: 3000, totalCgst: 270, totalSgst: 270, roundOff: 0, grandTotal: 3540, createdAt: '', gstMode: 'exclusive' as const };
    return <div aria-hidden="true" className="pointer-events-none absolute origin-top-left"
      style={{ width: `${dims.width}mm`, transform: `scale(${theme.paperSize === 'pos' ? 0.4 : 0.23})` }}>
      <DocumentRenderer themeId={themeId} settings={template.settings ?? DEFAULT_TEMPLATE_SETTINGS}
        company={companyProfile} customer={customer} quotation={quotation} products={products} schema={template.schema} />
    </div>;
  }

  return (
    <div
      className="bg-white shadow-sm absolute transform origin-top-left"
      style={{
        width: dims.width * MM_TO_PX * 0.4,
        height: dims.height * MM_TO_PX * 0.4,
        transform: 'scale(0.4)',
        transformOrigin: 'top left',
      }}
    >
      {(template.blocks || []).filter(b => b.visible && b.zone === 'canvas' && b.x !== undefined && b.y !== undefined).map(block => (
        <div
          key={block.id}
          className="absolute overflow-hidden"
          style={{
            left: (block.x || 0) * MM_TO_PX,
            top: (block.y || 0) * MM_TO_PX,
            width: (block.width || 60) * MM_TO_PX,
            height: (block.height || 30) * MM_TO_PX,
          }}
        >
          {block.type === 'company_logo' && companyProfile.logo && (
            <div className="w-full h-full bg-slate-200" />
          )}
          {block.type === 'company_details' && (
            <div className="text-sm font-bold">{companyProfile.companyName || 'Company'}</div>
          )}
          {block.type === 'quotation_number' && (
            <div className="text-xs font-semibold">QT-2024-0001</div>
          )}
          {block.type === 'customer_details' && (
            <div className="text-xs">Customer Name</div>
          )}
          {block.type === 'product_table' && (
            <div className="w-full h-full bg-slate-100 text-xs p-0.5">Table</div>
          )}
          {block.type === 'totals' && (
            <div className="text-xs text-right">Total</div>
          )}
          {(block.type === 'bank_details' || block.type === 'terms_conditions') && (
            <div className="text-xs text-slate-500">{block.type === 'bank_details' ? 'Bank' : 'Terms'}</div>
          )}
          {block.type === 'signature_box' && (
            <div className="border-t border-gray-400 mt-auto text-xs text-center">Sign</div>
          )}
        </div>
      ))}
    </div>
  );
}
