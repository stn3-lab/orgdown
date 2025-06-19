
import React from 'react';
import SectionShell from '../components/common/SectionShell.tsx';

const SpacingBlock: React.FC<{ size: string; twClass: string; pixels: string; description: string; isDark?: boolean }> = ({ size, twClass, pixels, description, isDark }) => (
  <div className={`p-3 border rounded-md ${isDark ? 'bg-slate-700 border-slate-600' : 'bg-slate-100 border-slate-300'}`}>
    <div className="flex items-center space-x-2 mb-2">
      <div className={`w-8 h-8 ${twClass.startsWith('p') || twClass.startsWith('m') || twClass.startsWith('gap') ? 'bg-brand-primary' : ''} ${isDark ? 'bg-opacity-50' : ''}`}></div>
      <div>
        <div className={`text-sm font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{size} ({pixels})</div>
        <div className={`text-xs font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{twClass}</div>
      </div>
    </div>
    <p className={`text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{description}</p>
  </div>
);

const SpacingPage: React.FC = () => {
  const spacingScale = [
    { token: 'space-1', value: '4px', tw: 'p/m-1, gap-1', usage: 'Micro-spacing, e.g., inside compact elements.' },
    { token: 'space-2', value: '8px', tw: 'p/m-2, gap-2', usage: 'Tight grouping, e.g., icon and text label.' },
    { token: 'space-3', value: '12px', tw: 'p/m-3, gap-3', usage: 'Spacing in dense lists (e.g., task items).' },
    { token: 'space-4', value: '16px', tw: 'p/m-4, gap-4', usage: 'Default element spacing. Form fields, medium button padding.' },
    { token: 'space-6', value: '24px', tw: 'p/m-6, gap-6', usage: 'Default card/component padding. Spacing between larger components.' },
    { token: 'space-8', value: '32px', tw: 'p/m-8, gap-8', usage: 'Section-level spacing and page margins (desktop).' },
    { token: 'space-12', value: '48px', tw: 'p/m-12, gap-12', usage: 'Large vertical spacing between major page sections.' },
    { token: 'space-16', value: '64px', tw: 'p/m-16, gap-16', usage: '"Hero" spacing for splash screens.' },
  ];

  const layoutRegions = [
    { name: 'Main Sidebar (Left Navigation)', defaultWidth: '280px', collapsedWidth: '72px' },
    { name: 'Inspector Sidebar (Right Contextual Pane)', defaultWidth: '320px', collapsedWidth: 'N/A' },
    { name: 'Main Header', height: '64px' },
  ];

  const breakpoints = [
    { name: 'sm', value: '640px' },
    { name: 'md', value: '768px' },
    { name: 'lg', value: '1024px' },
    { name: 'xl', value: '1280px' },
  ];

  return (
    <SectionShell title="Spacing & Layout" description="Details the spatial system based on a 4px unit, responsive grids, and consistent component padding, as per Guideline Section 7.">
      
      <div className="p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Base Unit & Spacing Scale</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-1">
          The entire spatial system is built upon a **Base Unit: 4px**. All spacing, padding, and margin values are multiples of this unit.
        </p>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          The following tokens are used for predictable and maintainable spacing. (Visualized with padding)
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {spacingScale.map(item => (
            <div key={item.token} className="bg-bg-base dark:bg-slate-950 p-4 rounded-lg border border-border-default dark:border-slate-700">
              <div className="flex items-center space-x-4 mb-2">
                <div className={`w-16 h-8 bg-brand-primary ${item.tw.split(', ')[0].replace('p/m','p')}`}></div>
                <div>
                  <p className="font-semibold text-text-primary dark:text-slate-100">{item.token} ({item.value})</p>
                  <p className="text-xs font-mono text-text-secondary dark:text-slate-400">{item.tw}</p>
                </div>
              </div>
              <p className="text-xs text-text-secondary dark:text-slate-400">{item.usage}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Layout Grids</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-2">
          A 12-column responsive grid system organizes "floating cards".
        </p>
        <ul className="list-disc pl-5 space-y-1 text-small text-text-secondary dark:text-slate-400 mb-4">
          <li>**Gutter Width**: space-6 (24px)</li>
          <li>**Page Margins**:
            <ul className="list-circle pl-5">
              <li>Desktop: space-8 (32px)</li>
              <li>Tablet: space-6 (24px)</li>
              <li>Mobile: space-4 (16px)</li>
            </ul>
          </li>
        </ul>
        <div className="bg-bg-base dark:bg-slate-950 p-4 rounded-md border border-border-default dark:border-slate-700">
          <p className="text-sm font-medium text-text-primary dark:text-slate-100 mb-2">Conceptual 12-Column Grid:</p>
          <div className="grid grid-cols-12 gap-x-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="h-24 bg-bg-ui dark:bg-slate-800 rounded flex items-center justify-center text-xs text-text-secondary dark:text-slate-400">
                Col {i + 1}
              </div>
            ))}
          </div>
           <p className="text-xs text-text-secondary dark:text-slate-400 mt-2">Gutters are space-6 (24px).</p>
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Card Internals (Padding & Content Spacing)</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">
          Standardized internal card structure for predictability.
        </p>
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-bg-base dark:bg-slate-950 border border-border-default dark:border-slate-700 rounded-xl shadow-md">
            <div className="p-6"> {/* Default Card Padding: space-6 (24px) */}
              <h4 className="text-h3-d font-semibold text-text-primary dark:text-slate-100">Card Title</h4>
              <div className="mt-4"> {/* Spacing between title and body: space-4 (16px) */}
                <p className="text-body text-text-secondary dark:text-slate-400 mb-4">This card demonstrates default padding (24px). Spacing between elements like this paragraph and the title is 16px.</p>
                <div className="bg-bg-ui dark:bg-slate-800 p-3 rounded-md text-sm text-text-primary dark:text-slate-100">
                  Internal element example.
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-border-subtle dark:border-slate-800"> {/* Card Footer Padding: py-4 (16px), px-6 (24px) */}
              <p className="text-small text-text-secondary dark:text-slate-400">Card Footer (16px vertical, 24px horizontal padding)</p>
            </div>
          </div>
          <div>
            <h5 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-2">Key Spacing Rules:</h5>
            <ul className="list-disc pl-5 space-y-1 text-small text-text-secondary dark:text-slate-400">
              <li>**Default Card Padding**: `space-6` (24px) on all sides.</li>
              <li>**Card Header/Footer Padding**: `py-4` (16px), `px-6` (24px).</li>
              <li>**Title to Body Spacing**: `space-4` (16px).</li>
              <li>**Stacked Internal Elements**: `space-4` (16px).</li>
              <li>**List Items within Card**: `space-3` (12px).</li>
            </ul>
          </div>
        </div>
      </div>
      
      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Layout Regions (Application Frame)</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">Defined dimensions for main application frame components.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-small">
            <thead className="text-label text-text-secondary dark:text-slate-400 uppercase">
              <tr>
                <th className="py-2 px-3 font-medium">Region</th>
                <th className="py-2 px-3 font-medium">Default Width/Height</th>
                <th className="py-2 px-3 font-medium">Collapsed Width</th>
              </tr>
            </thead>
            <tbody className="text-text-primary dark:text-slate-100">
              {layoutRegions.map(region => (
                <tr key={region.name} className="border-t border-border-subtle dark:border-slate-800">
                  <td className="py-3 px-3 font-medium">{region.name}</td>
                  <td className="py-3 px-3">{region.defaultWidth || region.height}</td>
                  <td className="py-3 px-3">{region.collapsedWidth || 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">The Golden Rule of Spacing</h3>
        <p className="text-body text-text-secondary dark:text-slate-400">
          When in doubt, use **space-4 (16px)** for spacing *between* elements, and **space-6 (24px)** for padding *around* elements. This covers 80% of use cases.
        </p>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Responsive Breakpoints</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">Explicit breakpoints for layout changes. Left sidebar auto-collapses below 'lg'.</p>
        <div className="flex flex-wrap gap-4">
          {breakpoints.map(bp => (
            <div key={bp.name} className="bg-bg-ui dark:bg-slate-800 p-3 rounded-md text-center">
              <p className="font-semibold text-text-primary dark:text-slate-100 uppercase">{bp.name}</p>
              <p className="text-sm text-text-secondary dark:text-slate-400">{bp.value}</p>
            </div>
          ))}
        </div>
      </div>

    </SectionShell>
  );
};

export default SpacingPage;