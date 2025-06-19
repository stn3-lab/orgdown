
import React from 'react';
import SectionShell from '../components/common/SectionShell.tsx';

const TypographyPage: React.FC = () => {

  const typeScale = [
    { name: 'Heading 1', desktop: '32px / 40px', mobile: '28px / 36px', weight: 'Bold (700)', tag: '<h1>', class: 'text-h1-d md:text-h1-m font-bold' },
    { name: 'Heading 2', desktop: '24px / 32px', mobile: '22px / 30px', weight: 'SemiBold (600)', tag: '<h2>', class: 'text-h2-d md:text-h2-m font-semibold' },
    { name: 'Heading 3', desktop: '20px / 28px', mobile: '18px / 26px', weight: 'SemiBold (600)', tag: '<h3>', class: 'text-h3-d md:text-h3-m font-semibold' },
    { name: 'Body (Default)', desktop: '16px / 26px', mobile: '16px / 26px', weight: 'Regular (400)', tag: '<p>', class: 'text-body font-regular' },
    { name: 'Body Small', desktop: '14px / 22px', mobile: '14px / 22px', weight: 'Regular (400)', tag: '<small>', class: 'text-small font-regular' },
    { name: 'Label', desktop: '12px / 16px', mobile: '12px / 16px', weight: 'Medium (500)', tag: '<label>', class: 'text-label font-medium' },
  ];

  const uiApplication = [
    { element: 'Page/View Titles', style: 'Heading 2' },
    { element: 'Section/Card Titles', style: 'Heading 3' },
    { element: 'Button Text', style: 'Body Small, Medium (500) weight' },
    { element: 'Input Field Text', style: 'Body Small' },
    { element: 'Form Labels, Metadata, Tooltips', style: 'Label' },
  ];

  const contentApplication = [
    { element: 'Org Mode/Markdown Headings (*, ** or #, ##)', style: 'Map directly to Heading 1, Heading 2, etc.' },
    { element: 'Paragraphs', style: 'Body (Default)' },
    { element: 'Bold (*text*)', style: 'Bold (700) weight' },
    { element: 'Italic (/text/)', style: 'Italic style' },
    { element: 'Verbatim/Code (`text`)', style: 'JetBrains Mono, subtle background (bg-bg-subtle dark:bg-slate-900)' },
    { element: 'Strikethrough (+text+)', style: 'Line-through decoration' },
  ];

  const typographicPrinciples = [
    "System over Whim: A single, harmonious type scale governs all text.",
    "Separate Concerns: The UI's typography is distinct from the content's typography. The UI is for function; the content is for focus.",
    "Defaults are Smart, Customization is Empowering: Provide excellent, thoughtful defaults, but give users meaningful control over their personal reading and writing space.",
    "Structure is Visual: The visual hierarchy of text directly reflects its semantic structure, aiding comprehension and accessibility.",
  ];


  return (
    <SectionShell title="Typography" description="Defines the typographic system for OrgDown, ensuring readability and clear hierarchy.">
      
      <div className="p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Font Families</h3>
        <div className="space-y-6">
          <div>
            <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-1">UI Fonts ("Chrome")</h4>
            <p className="text-small text-text-secondary dark:text-slate-400">Used for all non-content areas (menus, buttons, labels). Clear, efficient, and unobtrusive.</p>
            <p className="mt-2 p-3 bg-bg-base dark:bg-slate-950 rounded-md font-sans text-text-primary dark:text-slate-100">Primary UI Font: Figtree (with Alibaba PuHuiTi 2.0 for Chinese)</p>
            <p className="mt-1 text-xs text-text-secondary dark:text-slate-400 font-sans">Example: <span className="font-semibold">Save Changes</span> | Settings | Navigation Item</p>
          </div>
          <div>
            <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-1">Content Fonts ("Canvas")</h4>
            <p className="text-small text-text-secondary dark:text-slate-400">For user's notes and documents. Prioritizes long-term reading comfort. Users can choose in settings.</p>
            <div className="mt-2 space-y-2">
              <div className="p-3 bg-bg-base dark:bg-slate-950 rounded-md">
                <p className="font-content text-text-primary dark:text-slate-100">Default (Clarity & Universal): Inter (with Source Han Sans)</p>
                <p className="font-content text-sm text-text-secondary dark:text-slate-400">The quick brown fox jumps over the lazy dog. 敏捷的棕色狐狸跳过懒狗。</p>
              </div>
              <div className="p-3 bg-bg-base dark:bg-slate-950 rounded-md">
                <p className="font-content-serif text-text-primary dark:text-slate-100">Immersive Reading (Serif): Source Serif Pro (with Source Han Serif)</p>
                <p className="font-content-serif text-sm text-text-secondary dark:text-slate-400">The quick brown fox jumps over the lazy dog. 敏捷的棕色狐狸跳过懒狗。</p>
              </div>
              <div className="p-3 bg-bg-base dark:bg-slate-950 rounded-md">
                <p className="font-content-mono text-text-primary dark:text-slate-100">Structured Thinking (Monospace): JetBrains Mono (with Source Han Sans)</p>
                <p className="font-content-mono text-sm text-text-secondary dark:text-slate-400">The quick brown fox jumps over the lazy dog. 敏捷的棕色狐狸跳过懒狗。</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Master Type Scale</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-small">
            <thead className="text-label text-text-secondary dark:text-slate-400 uppercase">
              <tr>
                <th className="py-2 px-3 font-medium">Name</th>
                <th className="py-2 px-3 font-medium">Desktop (Size/Line Height)</th>
                <th className="py-2 px-3 font-medium">Mobile (Size/Line Height)</th>
                <th className="py-2 px-3 font-medium">Weight</th>
                <th className="py-2 px-3 font-medium">Example</th>
              </tr>
            </thead>
            <tbody className="text-text-primary dark:text-slate-100">
              {typeScale.map(item => (
                <tr key={item.name} className="border-t border-border-subtle dark:border-slate-800">
                  <td className="py-3 px-3 font-medium">{item.name}</td>
                  <td className="py-3 px-3">{item.desktop}</td>
                  <td className="py-3 px-3">{item.mobile}</td>
                  <td className="py-3 px-3">{item.weight}</td>
                  <td className={`py-3 px-3 ${item.class}`}>OrgDown Sample Text</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Application of Type Scale</h3>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-2">Interface Typography ("Chrome")</h4>
            <ul className="list-disc pl-5 space-y-1 text-small text-text-secondary dark:text-slate-400">
              {uiApplication.map(item => <li key={item.element}><strong>{item.element}:</strong> {item.style}</li>)}
            </ul>
          </div>
          <div>
            <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-2">Content Typography ("Canvas")</h4>
             <ul className="list-disc pl-5 space-y-1 text-small text-text-secondary dark:text-slate-400">
              {contentApplication.map(item => <li key={item.element}><strong>{item.element}:</strong> {item.style}</li>)}
            </ul>
          </div>
        </div>
      </div>
      
      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Paragraphs, Lists & Spacing (Content Area)</h3>
        <div className="font-content text-body text-text-primary dark:text-slate-100">
          <p className="mb-3">This is a standard paragraph using the 'Body (Default)' style. It has a 0.75em (12px for 16px font) margin at the bottom. The quick brown fox jumps over the lazy dog.</p>
          <p className="mb-3">Another paragraph follows, demonstrating the spacing. Laudem et explicitte expectationes confirmationem meam et probans hoc textu. Ut nos iter per consilium elementa, hoc application providebit a visual reference pro omnibus membris quadrigis.</p>
          
          <ul className="list-disc pl-6 space-y-1 my-3">
            <li>Unordered list item 1. List items have 0.25em margin.</li>
            <li>Unordered list item 2.
              <ul className="list-disc pl-6 space-y-1 mt-1">
                <li>Nested list item 2.1. Indented by 24px.</li>
                <li>Nested list item 2.2.</li>
              </ul>
            </li>
            <li>Unordered list item 3.</li>
          </ul>

          <ol className="list-decimal pl-6 space-y-1 my-3">
            <li>Ordered list item 1.</li>
            <li>Ordered list item 2.</li>
          </ol>
          <p className="text-small mb-3 dark:text-slate-300">
            Inline formatting: <strong className="font-bold">Bold (*text*)</strong>, <em className="italic">Italic (/text/)</em>, <code className="font-content-mono bg-bg-subtle dark:bg-slate-900 text-sm p-1 rounded-md mx-1">Verbatim/Code (\`text\`)</code>, and <s className="line-through">Strikethrough (+text+)</s>.
          </p>
          <p className="text-xs text-text-secondary dark:text-slate-400">
            Note: Default line length (measure) for content is 65-75 characters, user-configurable. Readability controls (font choice, line length, line height) will be available in settings.
          </p>
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Typographic Principles Summary</h3>
        <ul className="list-disc pl-5 space-y-2 text-body text-text-secondary dark:text-slate-400">
          {typographicPrinciples.map(principle => <li key={principle}>{principle}</li>)}
        </ul>
      </div>

    </SectionShell>
  );
};

export default TypographyPage;