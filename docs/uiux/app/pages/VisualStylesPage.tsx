
import React from 'react';
import SectionShell from '../components/common/SectionShell.tsx';

const VisualStyleCard: React.FC<{ title: string; children: React.ReactNode; className?: string }> = ({ title, children, className }) => (
  <div className={`bg-bg-subtle dark:bg-slate-900 p-6 rounded-xl shadow-md ${className}`}>
    <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">{title}</h3>
    {children}
  </div>
);

const VisualStylesPage: React.FC = () => {
  const shadowClasses = {
    md: 'shadow-md', // 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)
    xl: 'shadow-xl', // 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)
  };

  const borderRadiusClasses = [
    { name: 'Small (rounded-md)', class: 'rounded-md', size: '6px', usage: 'Subtle elements like tags, labels, inline code blocks.' },
    { name: 'Medium (rounded-xl)', class: 'rounded-xl', size: '12px', usage: 'Default for UI "cards," input fields, component containers.' },
    { name: 'Large / Pill (rounded-full)', class: 'rounded-full', size: '9999px', usage: 'Primary action buttons, search bars, circular elements (avatars).' },
  ];

  return (
    <SectionShell title="Visual Style & Effects" description="Defines Z-axis hierarchy, shadows, border radius, strokes, and dividers for a subtle, sophisticated look (Guideline Section 8).">

      <VisualStyleCard title="Z-Axis Hierarchy & Shadows">
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">
          A strict maximum of three primary layers (Canvas, Workspace, Moment) defined by elevation and shadows.
        </p>
        <div className="space-y-6">
          <div>
            <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-1">Layer 1: The Canvas (z-index: 0)</h4>
            <p className="text-small text-text-secondary dark:text-slate-400">Base background, no elevation. Shadow: None.</p>
            <div className="mt-2 p-4 h-20 bg-bg-base dark:bg-slate-950 border border-border-default dark:border-slate-700 rounded-md flex items-center justify-center">
              <span className="text-text-secondary dark:text-slate-400">Canvas Layer</span>
            </div>
          </div>

          <div>
            <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-1">Layer 2: The Workspace (z-index: 10)</h4>
            <p className="text-small text-text-secondary dark:text-slate-400">Primary interactive layer (notes, sidebars, cards). Shadow: <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded">{shadowClasses.md}</code>.</p>
            <div className={`mt-2 p-4 h-20 bg-bg-subtle dark:bg-slate-900 rounded-xl ${shadowClasses.md} flex items-center justify-center`}>
              <span className="text-text-primary dark:text-slate-100">Workspace Element (shadow-md)</span>
            </div>
            <pre className="mt-2 p-2 bg-bg-base dark:bg-slate-950 rounded-md text-xs text-text-secondary dark:text-slate-400 overflow-x-auto">
              CSS: {`0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)`}
            </pre>
          </div>

          <div>
            <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-1">Layer 3: The Moment (z-index: 20)</h4>
            <p className="text-small text-text-secondary dark:text-slate-400">Transient, high-priority UI (modals, command palettes, dropdowns). Shadow: <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded">{shadowClasses.xl}</code>.</p>
            <div className={`mt-2 p-4 h-20 bg-bg-base dark:bg-slate-950 rounded-xl ${shadowClasses.xl} flex items-center justify-center`}>
              <span className="text-text-primary dark:text-slate-100">Moment Element (shadow-xl)</span>
            </div>
             <pre className="mt-2 p-2 bg-bg-subtle dark:bg-slate-900 rounded-md text-xs text-text-secondary dark:text-slate-400 overflow-x-auto">
              CSS: {`0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)`}
            </pre>
          </div>
        </div>
      </VisualStyleCard>

      <VisualStyleCard title="Border Radius" className="mt-8">
        <p className="text-body text-text-secondary dark:text-slate-400 mb-6">
          Creates a modern, friendly, and approachable interface. Large button radii set the tone.
        </p>
        <div className="grid md:grid-cols-3 gap-6">
          {borderRadiusClasses.map(item => (
            <div key={item.name} className="text-center">
              <div className={`bg-brand-primary h-24 w-full flex items-center justify-center text-white ${item.class} mb-2`}>
                {item.size}
              </div>
              <p className="text-sm font-semibold text-text-primary dark:text-slate-100">{item.name}</p>
              <p className="text-xs text-text-secondary dark:text-slate-400">{item.usage}</p>
            </div>
          ))}
        </div>
      </VisualStyleCard>

      <VisualStyleCard title="Strokes / Borders" className="mt-8">
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">
          Used sparingly to define interactive element boundaries. Relies more on spacing and shadows for separation.
        </p>
        <div className="space-y-4">
          <div>
            <p className="text-small font-medium text-text-primary dark:text-slate-100 mb-1">Default Border:</p>
            <div className="p-4 border border-border-default dark:border-slate-700 rounded-md bg-bg-base dark:bg-slate-950">
              1px solid <code className="text-xs p-1 bg-bg-subtle dark:bg-slate-900 rounded">border-border-default</code> (#CBD5E1 / #334155)
            </div>
          </div>
          <div>
            <p className="text-small font-medium text-text-primary dark:text-slate-100 mb-1">Focus Border (Accessibility):</p>
            <div className="p-4 border-2 border-brand-primary rounded-md bg-bg-base dark:bg-slate-950">
              2px solid <code className="text-xs p-1 bg-bg-subtle dark:bg-slate-900 rounded">border-brand-primary</code> (#2563EB)
            </div>
            <p className="text-xs text-text-secondary dark:text-slate-400 mt-1">Typically applied with an outline offset, or by thickening existing border.</p>
          </div>
          <div>
            <p className="text-small font-medium text-text-primary dark:text-slate-100 mb-1">Subtle Border (Dividers):</p>
            <div className="p-4 border border-border-subtle dark:border-slate-800 rounded-md bg-bg-base dark:bg-slate-950">
              1px solid <code className="text-xs p-1 bg-bg-subtle dark:bg-slate-900 rounded">border-border-subtle</code> (#E2E8F0 / #1E293B)
            </div>
          </div>
        </div>
        <p className="mt-4 text-small text-text-secondary dark:text-slate-400">Style: Always solid lines.</p>
      </VisualStyleCard>

      <VisualStyleCard title="Dividers" className="mt-8">
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">
          Used to create logical separation within a single component or card. Should be almost imperceptible.
        </p>
        <div className="p-4 bg-bg-base dark:bg-slate-950 rounded-md border border-border-default dark:border-slate-700">
          <p className="text-text-primary dark:text-slate-100">Content above divider.</p>
          <hr className="my-4 border-border-subtle dark:border-slate-800" /> {/* Horizontal Divider */}
          <p className="text-text-primary dark:text-slate-100">Content below divider.</p>
        </div>
        <p className="mt-2 text-small text-text-secondary dark:text-slate-400">
          Style: 1px solid line. Color: <code className="text-xs p-1 bg-bg-subtle dark:bg-slate-900 rounded">border-border-subtle</code>.
        </p>
      </VisualStyleCard>
      
      <VisualStyleCard title="Glassmorphism / Blur Effects" className="mt-8">
        <p className="text-body font-semibold text-functional-error dark:text-red-500">
          Not Used.
        </p>
        <p className="text-body text-text-secondary dark:text-slate-400 mt-1">
          In alignment with our shallow Z-axis and focus on clarity, OrgDown avoids frosted glass or background blur effects to maintain crisp, clear, and focused layers, and prevent performance overhead.
        </p>
      </VisualStyleCard>

    </SectionShell>
  );
};

export default VisualStylesPage;