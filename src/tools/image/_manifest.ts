import type { ToolMeta } from '../../registry/types';

const img = ['image/*'];

const manifest: ToolMeta[] = [
  { slug: 'image-compressor', name: 'Image Compressor', description: 'Make a JPG, PNG or WebP smaller, with a quality slider.', category: 'image', audiences: ['students', 'creators', 'business'], keywords: ['reduce image size', 'compress jpg', 'compress png', 'under 100kb'], accepts: img },
  { slug: 'image-converter', name: 'Image Converter', description: 'Convert images between JPG, PNG, WebP and AVIF.', category: 'image', audiences: ['students', 'creators', 'designers'], keywords: ['png to jpg', 'webp to png', 'heic', 'jpg to webp'], accepts: img },
  { slug: 'image-resizer', name: 'Image Resizer', description: 'Resize by pixels or percentage, with the aspect ratio locked.', category: 'image', audiences: ['students', 'creators', 'designers'], keywords: ['resize photo', 'change dimensions', 'passport photo size'], accepts: img },
  { slug: 'image-cropper', name: 'Image Cropper', description: 'Crop to any area or a fixed aspect ratio.', category: 'image', audiences: ['students', 'creators', 'designers'], keywords: ['crop photo', 'square crop'], accepts: img },
  { slug: 'rotate-flip-image', name: 'Rotate and Flip Image', description: 'Turn an image by 90 degrees or mirror it.', category: 'image', audiences: ['creators'], keywords: ['mirror image', 'rotate photo'], accepts: img },
  { slug: 'photo-editor', name: 'Photo Editor', description: 'Crop, rotate, adjust light and colour, and apply filters.', category: 'image', audiences: ['creators', 'students', 'designers'], keywords: ['brightness', 'contrast', 'filters', 'edit photo'], accepts: img },
  { slug: 'batch-image-processor', name: 'Batch Image Processor', description: 'Resize, convert and compress many images, then save them as a ZIP.', category: 'image', audiences: ['creators', 'business', 'designers'], keywords: ['bulk resize', 'bulk convert'], accepts: img },
  { slug: 'remove-exif', name: 'Remove Image Metadata', description: 'See and strip EXIF and GPS data from photos before you share them.', category: 'image', audiences: ['creators'], keywords: ['exif remover', 'remove location', 'gps', 'privacy'], accepts: img },
  { slug: 'image-to-base64', name: 'Image to Base64', description: 'Turn an image into a Base64 data URL for CSS or HTML.', category: 'image', audiences: ['developers', 'designers'], keywords: ['data uri', 'inline image'], accepts: img },
  { slug: 'color-picker-from-image', name: 'Colour Picker from Image', description: 'Click any pixel to get its HEX and RGB, plus the main colours.', category: 'image', audiences: ['designers', 'creators', 'developers'], keywords: ['eyedropper', 'color palette from image', 'extract colors'], accepts: img },
  { slug: 'favicon-generator', name: 'Favicon Generator', description: 'Make favicon PNGs, an ICO file and the HTML tags from one image.', category: 'image', audiences: ['developers', 'designers'], keywords: ['ico', 'apple touch icon', 'site icon'], accepts: img },
];

export default manifest;
