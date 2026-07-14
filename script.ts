import fs from 'fs';
import path from 'path';

const filePath = path.join(process.cwd(), 'src', 'App.tsx');
let content = fs.readFileSync(filePath, 'utf-8');

const classMap: Record<string, string> = {
  'bg-emerald-50 text-emerald-700': 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',
  'bg-rose-50 text-rose-700': 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400',
  'bg-emerald-100 text-emerald-700': 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400',
  'bg-amber-50 border border-amber-200': 'bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800',
  'text-amber-500': 'text-amber-500 dark:text-amber-400',
  'text-amber-800': 'text-amber-800 dark:text-amber-300',
  'text-amber-700': 'text-amber-700 dark:text-amber-400',
  'hover:bg-emerald-50': 'hover:bg-emerald-50 dark:hover:bg-emerald-900/20',
};

Object.entries(classMap).forEach(([from, to]) => {
  // Simple string replace for exact matches
  content = content.split(from).join(to);
});

// Fix any double darks if they happened
content = content.replace(/dark:bg-emerald-900\/30 dark:bg-emerald-900\/30/g, 'dark:bg-emerald-900/30');
content = content.replace(/dark:text-emerald-400 dark:text-emerald-400/g, 'dark:text-emerald-400');

fs.writeFileSync(filePath, content);
console.log('Replaced more classes in App.tsx');


