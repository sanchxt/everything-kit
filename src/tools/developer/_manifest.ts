import type { ToolMeta } from '../../registry/types';
import { transformsFor } from '../text/_manifest';

const manifest: ToolMeta[] = [
  { slug: 'json-formatter', name: 'JSON Formatter', description: 'Format, validate and minify JSON, with clear error positions.', category: 'developer', audiences: ['developers'], keywords: ['json beautifier', 'json validator', 'pretty print', 'minify json'], accepts: ['application/json', '.json'] },
  { slug: 'regex-tester', name: 'Regex Tester', description: 'Test a regular expression live, with matches, groups and replace.', category: 'developer', audiences: ['developers'], keywords: ['regular expression', 'regexp'] },
  { slug: 'diff-checker', name: 'Diff Checker', description: 'Compare two texts and see what was added and removed.', category: 'developer', audiences: ['developers', 'writers', 'students'], keywords: ['compare text', 'text difference'] },
  { slug: 'jwt-decoder', name: 'JWT Decoder', description: 'Read a JSON Web Token’s header and claims, and check its expiry.', category: 'developer', audiences: ['developers'], keywords: ['json web token', 'decode token'] },
  { slug: 'hash-generator', name: 'Hash Generator', description: 'SHA-1, SHA-256, SHA-384 and SHA-512 hashes of text, plus HMAC.', category: 'developer', audiences: ['developers'], keywords: ['sha256', 'checksum', 'hmac'] },
  { slug: 'timestamp-converter', name: 'Timestamp Converter', description: 'Convert Unix time to dates and back, in any time zone.', category: 'developer', audiences: ['developers'], keywords: ['epoch', 'unix time', 'iso 8601'] },
  { slug: 'uuid-generator', name: 'UUID Generator', description: 'Make UUID v4 or time-ordered v7 IDs in bulk.', category: 'developer', audiences: ['developers'], keywords: ['guid', 'unique id'] },
  { slug: 'number-base-converter', name: 'Number Base Converter', description: 'Convert numbers between binary, octal, decimal and hex.', category: 'developer', audiences: ['developers', 'students'], keywords: ['binary to decimal', 'hex to decimal', 'radix'] },
  { slug: 'csv-to-json', name: 'CSV to JSON', description: 'Turn CSV into a JSON array, with header and type options.', category: 'developer', audiences: ['developers', 'business'], keywords: ['convert csv'], accepts: ['text/csv', '.csv', '.tsv'] },
  { slug: 'json-to-csv', name: 'JSON to CSV', description: 'Turn a JSON array of objects into CSV.', category: 'developer', audiences: ['developers', 'business'], keywords: ['export csv', 'json to excel'], accepts: ['application/json', '.json'] },
  { slug: 'url-parser', name: 'URL Parser', description: 'Break a URL into protocol, host, path and query parameters.', category: 'developer', audiences: ['developers'], keywords: ['query string', 'parse url'] },
  ...transformsFor('developer'),
];

export default manifest;
