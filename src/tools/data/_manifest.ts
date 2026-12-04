import type { ToolMeta } from '../../registry/types';

const manifest: ToolMeta[] = [
  { slug: 'csv-studio', name: 'CSV Studio', description: 'Open a CSV as a table to sort, filter, edit and clean it, then export CSV, JSON, Markdown or SQL.', category: 'data', audiences: ['developers', 'business'], keywords: ['csv viewer', 'csv editor', 'remove duplicates', 'spreadsheet'], accepts: ['text/csv', '.csv', '.tsv', 'text/tab-separated-values'] },
  { slug: 'json-studio', name: 'JSON Studio', description: 'Explore JSON as a tree, search it, copy paths, and turn it into TypeScript types.', category: 'data', audiences: ['developers'], keywords: ['json viewer', 'json tree', 'json path', 'json to typescript'], accepts: ['application/json', '.json'] },
  { slug: 'json-to-yaml', name: 'JSON to YAML', description: 'Convert JSON to YAML.', category: 'data', audiences: ['developers'], keywords: ['yaml converter'], accepts: ['application/json', '.json'] },
  { slug: 'yaml-to-json', name: 'YAML to JSON', description: 'Convert YAML to JSON, with clear error positions.', category: 'data', audiences: ['developers'], keywords: ['yaml parser', 'yml to json'], accepts: ['.yaml', '.yml'] },
  { slug: 'sql-formatter', name: 'SQL Formatter', description: 'Format SQL queries for PostgreSQL, MySQL, SQLite and more.', category: 'data', audiences: ['developers'], keywords: ['sql beautifier', 'format query'], accepts: ['.sql'] },
  { slug: 'xml-formatter', name: 'XML Formatter', description: 'Format, validate and minify XML.', category: 'data', audiences: ['developers'], keywords: ['xml beautifier', 'xml validator', 'pretty print xml'], accepts: ['.xml', 'application/xml', 'text/xml'] },
];

export default manifest;
