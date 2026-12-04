import type { ToolMeta } from '../../registry/types';
import { calculatorsFor } from '../../engines/data/calculators-manifest';

const manifest: ToolMeta[] = [
  { slug: 'citation-generator', name: 'Citation Generator', description: 'Cite books, websites and journal articles in APA, MLA, Chicago and Harvard.', category: 'student', audiences: ['students', 'writers'], keywords: ['apa citation', 'mla citation', 'bibliography', 'reference'] },
  { slug: 'cover-page-maker', name: 'Cover Page Maker', description: 'Make an assignment or project cover page and save it as a PDF.', category: 'student', audiences: ['students'], keywords: ['assignment front page', 'title page', 'project cover'] },
  { slug: 'exam-countdown', name: 'Exam Countdown', description: 'Count down the days to each exam, saved on this device.', category: 'student', audiences: ['students'], keywords: ['days until exam', 'countdown timer'] },
  { slug: 'pomodoro-timer', name: 'Pomodoro Timer', description: 'Focus and break timer with sessions, sound and a daily count.', category: 'student', audiences: ['students', 'writers', 'developers'], keywords: ['focus timer', 'study timer', 'tomato timer'] },
  ...calculatorsFor('student'),
];

export default manifest;
