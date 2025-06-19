
import React from 'react';
import SectionShell from '../components/common/SectionShell.tsx';
import { Code2 } from 'lucide-react';

const CodeBlock: React.FC<{ children: React.ReactNode; language?: string; className?: string }> = ({ children, language = 'html', className = '' }) => (
  <pre className={`p-4 bg-bg-subtle dark:bg-slate-900 rounded-md text-sm text-text-primary dark:text-slate-100 overflow-x-auto ${className}`}>
    <code className={`language-${language}`}>{children}</code>
  </pre>
);

const DesignTokensPage: React.FC = () => {
  const managementPrinciples = [
    "Centralized Management: All design tokens are effectively defined in `tailwind.config` (visible in `index.html` for this CDN setup). This ensures consistency.",
    "Extending Tokens: To add new tokens or modify existing ones, update the `theme.extend` section of the Tailwind configuration.",
    "Syncing with Tailwind: Tailwind CSS automatically processes its configuration to generate utility classes. No manual 'syncing' is needed beyond ensuring the config is correct."
  ];

  const bestPractices = [
    "Use Meaningful Names: Tailwind's default utility classes (e.g., `bg-brand-primary`, `text-h1-d`, `space-4`) are derived from the token names in the config, promoting clarity.",
    "Avoid Hardcoding Values: Always use Tailwind utility classes (which represent tokens) instead of hardcoding pixel values, hex codes, etc., directly in components.",
    "Regularly Review and Update: Keep the `tailwind.config` aligned with evolving design requirements."
  ];

  return (
    <SectionShell title="Design Tokens" description="Explains how OrgDown manages design tokens, primarily through Tailwind CSS configuration (Guideline Section 5).">

      <div className="p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">5.1. What are Design Tokens?</h3>
        <p className="text-body text-text-secondary dark:text-slate-400">
          Design tokens are the single source of truth for all design decisions. They are named entities that store visual design attributes such as colors, typography, spacing, and more. Instead of using hardcoded values (like a hex code for a color or pixel value for spacing), you use a token.
        </p>
        <p className="text-body text-text-secondary dark:text-slate-400 mt-2">
          This approach ensures consistency, makes rebranding or theme updates easier, and improves collaboration between designers and developers.
        </p>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">5.2. Defining Design Tokens in OrgDown (via Tailwind CSS)</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-2">
          In this project, design tokens are defined within the <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">tailwind.config</code> object, which you can find in the <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">&lt;script&gt;</code> tag of <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">index.html</code>. Tailwind CSS then uses this configuration to generate utility classes that represent these tokens.
        </p>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">
          The <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">@theme</code> directive mentioned in the guidelines is a concept often used with Tailwind plugins or other CSS-in-JS solutions to directly access these theme values in custom CSS. While we don't use <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">@theme</code> directly in this CDN-based setup's custom CSS, the principle of a centralized theme configuration holds true.
        </p>
        <p className="text-small font-semibold text-text-primary dark:text-slate-100 mb-2">Example from <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">tailwind.config</code> (in <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">index.html</code>):</p>
        <CodeBlock language="javascript">
          {`tailwind.config = {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#2563EB', // Token: brand.primary
        },
        bg: { // These are now single values
          base: '#F8FAFC',    // Token: bg.base. Light: #F8FAFC, Dark: #020617 (slate.950)
        },
      },
      fontFamily: {
        sans: ['Figtree', /* ... */], // Token: fontFamily.sans
      },
      fontSize: {
        'h1-d': ['32px', '40px'], // Token: fontSize.h1-d
      },
      // ... other tokens for spacing, etc.
    }
  },
  // ...
}`}
        </CodeBlock>
        <p className="text-body text-text-secondary dark:text-slate-400 mt-4">
          Here, <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">brand.primary</code>, <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">bg.base</code>, <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">fontFamily.sans</code>, and <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">fontSize.h1-d</code> are effectively design tokens. Tailwind generates utility classes like <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">bg-brand-primary</code>, <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">bg-bg-base</code>, <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">font-sans</code>, and <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">text-h1-d</code> based on these.
           Dark mode is applied explicitly, e.g., <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">dark:bg-slate-950</code>.
        </p>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">5.3. Using Design Tokens (via Tailwind Utility Classes)</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">
          You use these design tokens by applying the corresponding Tailwind CSS utility classes in your HTML (or JSX in React components), including explicit `dark:` prefixes.
        </p>
        <p className="text-small font-semibold text-text-primary dark:text-slate-100 mb-2">Example Usage in HTML/JSX:</p>
        <CodeBlock language="html">
          {`<div class="bg-brand-primary text-white p-4 rounded-md">
  <!-- 
    bg-brand-primary uses the 'brand.primary' color token.
    (Assumes brand-primary is the same in light/dark or dark version is handled if needed)
  -->
  Example Content
</div>

<h1 class="text-h1-d font-sans text-text-primary dark:text-slate-100">
  <!-- 
    text-text-primary dark:text-slate-100 uses text.primary token with explicit dark variant.
  -->
  Main Heading
</h1>`}
        </CodeBlock>
         <p className="text-body text-text-secondary dark:text-slate-400 mt-4">
          The guideline's reference to <code className="text-xs p-1 bg-bg-base dark:bg-slate-950 rounded-md">var(--color-primary)</code> for custom CSS is how you might use CSS Custom Properties if you were defining them separately or using a build process that extracts Tailwind theme values into CSS variables. In this CDN setup, direct use of Tailwind classes with `dark:` prefixes is the primary method.
        </p>
      </div>
      
      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">5.4. Managing Design Tokens</h3>
        <ul className="list-disc pl-5 space-y-2 text-body text-text-secondary dark:text-slate-400">
          {managementPrinciples.map(principle => <li key={principle} dangerouslySetInnerHTML={{ __html: principle.replace(/`([^`]+)`/g, '<code class="text-xs p-0.5 bg-bg-base dark:bg-slate-950 rounded">$1</code>') }}></li>)}
        </ul>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">5.5. Best Practices</h3>
         <ul className="list-disc pl-5 space-y-2 text-body text-text-secondary dark:text-slate-400">
          {bestPractices.map(practice => <li key={practice} dangerouslySetInnerHTML={{ __html: practice.replace(/`([^`]+)`/g, '<code class="text-xs p-0.5 bg-bg-base dark:bg-slate-950 rounded">$1</code>') }}></li>)}
        </ul>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md flex items-start">
        <Code2 size={32} className="text-ai-accent mr-4 flex-shrink-0 mt-1" />
        <div>
          <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-2">Summary for OrgDown</h3>
          <p className="text-body text-text-secondary dark:text-slate-400">
            For the OrgDown UI/UX Guidelines Showcase, the <strong className="text-text-primary dark:text-slate-100">Tailwind CSS configuration</strong> (defined in <code className="text-xs p-0.5 bg-bg-base dark:bg-slate-950 rounded">index.html</code>) is the practical implementation of our design token system. By extending Tailwind's theme with specific colors, font sizes, families, and spacing scales, we create a rich set of utility classes that act as our design tokens. Adhering to these utilities, with explicit <code className="text-xs p-0.5 bg-bg-base dark:bg-slate-950 rounded">dark:</code> prefixes for dark mode, ensures visual consistency.
          </p>
        </div>
      </div>

    </SectionShell>
  );
};

export default DesignTokensPage;