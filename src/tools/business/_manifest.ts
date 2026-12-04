import type { ToolMeta } from '../../registry/types';
import { calculatorsFor } from '../../engines/data/calculators-manifest';

const manifest: ToolMeta[] = [
  { slug: 'invoice-generator', name: 'Invoice Generator', description: 'Make an invoice with your logo, line items and tax, and save it as a PDF.', category: 'business', audiences: ['business', 'creators'], keywords: ['invoice maker', 'gst invoice', 'bill', 'freelance invoice'] },
  { slug: 'quote-generator', name: 'Quote Generator', description: 'Make a price quote or estimate with line items and save it as a PDF.', category: 'business', audiences: ['business', 'creators'], keywords: ['quotation', 'estimate', 'proposal'] },
  { slug: 'receipt-generator', name: 'Receipt Generator', description: 'Make a payment receipt and save it as a PDF.', category: 'business', audiences: ['business'], keywords: ['payment receipt', 'cash receipt', 'rent receipt'] },
  { slug: 'payslip-generator', name: 'Payslip Generator', description: 'Make a salary slip with earnings and deductions and save it as a PDF.', category: 'business', audiences: ['business'], keywords: ['salary slip', 'pay stub', 'payroll'] },
  ...calculatorsFor('business'),
];

export default manifest;
