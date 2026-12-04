import type { ToolMeta } from '../../registry/types';

const manifest: ToolMeta[] = [
  { slug: 'zip-creator', name: 'ZIP Creator', description: 'Put files into one ZIP archive.', category: 'files', audiences: ['students', 'business'], keywords: ['compress files', 'zip folder'], accepts: ['*'] },
  { slug: 'zip-extractor', name: 'ZIP Extractor', description: 'Open a ZIP, see what is inside and save the files you want.', category: 'files', audiences: ['students', 'business'], keywords: ['unzip', 'extract zip', 'open zip'], accepts: ['application/zip', 'application/x-zip-compressed', '.zip'] },
  { slug: 'file-checksum', name: 'File Checksum', description: 'SHA-1, SHA-256 and SHA-512 hashes of a file, to check a download.', category: 'files', audiences: ['developers'], keywords: ['sha256 file', 'verify download', 'hash file'], accepts: ['*'] },
  { slug: 'file-inspector', name: 'File Inspector', description: 'Find a file’s real type from its bytes, with size, dates and a hex view.', category: 'files', audiences: ['developers'], keywords: ['file type', 'magic bytes', 'hex viewer', 'mime type'], accepts: ['*'] },
];

export default manifest;
