import type { ToolMeta } from '../../registry/types';

const pdf = ['application/pdf', '.pdf'];

const manifest: ToolMeta[] = [
  { slug: 'merge-pdf', name: 'Merge PDF', description: 'Join several PDFs into one, in the order you choose.', category: 'pdf', audiences: ['students', 'business'], keywords: ['combine pdf', 'join pdf'], accepts: pdf },
  { slug: 'split-pdf', name: 'Split PDF', description: 'Split a PDF by page ranges, every page, or every N pages.', category: 'pdf', audiences: ['students', 'business'], keywords: ['extract pages', 'separate pdf'], accepts: pdf },
  { slug: 'compress-pdf', name: 'Compress PDF', description: 'Make a PDF smaller by re-rendering its pages as JPEG.', category: 'pdf', audiences: ['students', 'business'], keywords: ['reduce pdf size', 'pdf under 1mb', 'shrink pdf'], accepts: pdf },
  { slug: 'images-to-pdf', name: 'Images to PDF', description: 'Turn JPG, PNG or WebP images into one PDF.', category: 'pdf', audiences: ['students', 'business'], keywords: ['jpg to pdf', 'png to pdf', 'photo to pdf'], accepts: ['image/*'] },
  { slug: 'pdf-to-images', name: 'PDF to Images', description: 'Save every page of a PDF as a PNG or JPG.', category: 'pdf', audiences: ['students', 'creators'], keywords: ['pdf to jpg', 'pdf to png'], accepts: pdf },
  { slug: 'rotate-pdf', name: 'Rotate PDF', description: 'Turn single pages or the whole PDF by 90 degrees.', category: 'pdf', audiences: ['students'], keywords: ['turn pdf', 'pdf sideways'], accepts: pdf },
  { slug: 'delete-pdf-pages', name: 'Delete PDF Pages', description: 'Remove the pages you do not need from a PDF.', category: 'pdf', audiences: ['students', 'business'], keywords: ['remove pages'], accepts: pdf },
  { slug: 'reorder-pdf-pages', name: 'Reorder PDF Pages', description: 'Move pages into a new order and save the PDF.', category: 'pdf', audiences: ['students'], keywords: ['rearrange pages', 'organize pdf', 'sort pages'], accepts: pdf },
  { slug: 'add-page-numbers', name: 'Add Page Numbers', description: 'Number the pages of a PDF, with position and format options.', category: 'pdf', audiences: ['students', 'business'], keywords: ['paginate pdf', 'page numbering'], accepts: pdf },
  { slug: 'watermark-pdf', name: 'Watermark PDF', description: 'Stamp text across every page of a PDF.', category: 'pdf', audiences: ['business', 'creators'], keywords: ['confidential', 'draft stamp'], accepts: pdf },
  { slug: 'pdf-metadata', name: 'PDF Metadata Editor', description: 'Read and change a PDF’s title, author, subject and keywords.', category: 'pdf', audiences: ['business', 'writers'], keywords: ['pdf properties', 'pdf info'], accepts: pdf },
  { slug: 'protect-pdf', name: 'Protect PDF', description: 'Lock a PDF with a password using AES-256 encryption.', category: 'pdf', audiences: ['business'], keywords: ['encrypt pdf', 'password pdf', 'lock pdf'], accepts: pdf },
  { slug: 'unlock-pdf', name: 'Unlock PDF', description: 'Remove the password from a PDF you can open.', category: 'pdf', audiences: ['students', 'business'], keywords: ['decrypt pdf', 'remove pdf password'], accepts: pdf },
];

export default manifest;
