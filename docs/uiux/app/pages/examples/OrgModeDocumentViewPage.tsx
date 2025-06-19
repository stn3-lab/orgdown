
import React from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';

// Helper component for Org Mode tasks
const OrgTask: React.FC<{ status: 'TODO' | 'DONE' | 'IN-PROGRESS'; children: React.ReactNode }> = ({ status, children }) => {
  let statusColorClass = '';
  let textColorClass = 'text-white'; // Default text color for badges

  switch (status) {
    case 'TODO':
      statusColorClass = 'bg-semantic-todo dark:bg-amber-300';
      textColorClass = 'text-black'; // Amber usually needs black text
      break;
    case 'DONE':
      statusColorClass = 'bg-semantic-done dark:bg-slate-500'; // Slate 500 for both
      break;
    case 'IN-PROGRESS':
      statusColorClass = 'bg-semantic-in-progress dark:bg-blue-400';
      textColorClass = 'text-white dark:text-black'; // Blue 400 needs black text in dark mode
      break;
  }

  return (
    <li className="flex items-start">
      <span className={`px-1.5 py-0.5 rounded text-xs font-semibold mr-2 mt-1 ${statusColorClass} ${textColorClass}`} style={{ fontSize: '10px' }}>
        {status}
      </span>
      <span className={status === 'DONE' ? 'line-through text-text-secondary dark:text-slate-500' : 'text-text-primary dark:text-slate-100'}>
        {children}
      </span>
    </li>
  );
};

const OrgModeDocumentViewPage: React.FC = () => {
  return (
    <SectionShell>
      <div className="bg-bg-subtle dark:bg-slate-900 p-6 rounded-xl shadow-md prose prose-sm sm:prose lg:prose-lg xl:prose-xl dark:prose-invert max-w-none font-content text-text-primary dark:text-slate-100 flex-grow overflow-y-auto">
        
        <h1 className="text-h1-d font-bold mb-4">Org Mode Document Title (Level 1)</h1>
        <p>This page demonstrates how an Org Mode document might be rendered. It uses the <code className="font-content-mono text-xs p-0.5 bg-bg-ui dark:bg-slate-800 rounded">font-content</code> family (Inter) for readability and specific styles for Org elements.</p>

        <h2 className="text-h2-d font-semibold mt-6 mb-3">Section: Core Concepts (Level 2)</h2>
        <p>
          Org Mode is fantastic for structuring notes. Here's some <strong className="font-bold">*bold text*</strong>, some <em className="italic">/italic text/</em>, and some <code className="font-content-mono bg-bg-ui dark:bg-slate-800 text-xs p-0.5 rounded-md mx-px">=verbatim or code=</code>. 
          Sometimes you might want to <s className="line-through">+strikethrough text+</s>.
        </p>
        <p>
          Links are important: <a href="#" className="text-brand-primary hover:underline">[[https://orgmode.org][Org Mode Official Site]]</a>.
        </p>

        <h3 className="text-h3-d font-semibold mt-4 mb-2">Subsection: Lists and Tasks (Level 3)</h3>
        
        <h4 className="font-semibold mt-3 mb-1 text-body">Unordered List Example:</h4>
        <ul className="list-disc pl-5 space-y-1 my-2">
          <li>First item in the list.</li>
          <li>Second item, which can be a bit longer to show how text wraps within the list item.</li>
          <li>Nested items:
            <ul className="list-circle pl-5 space-y-1 mt-1">
              <li>Sub-item A.</li>
              <li>Sub-item B, also potentially long.</li>
            </ul>
          </li>
        </ul>

        <h4 className="font-semibold mt-3 mb-1 text-body">Ordered List Example:</h4>
        <ol className="list-decimal pl-5 space-y-1 my-2">
          <li>Step one of a process.</li>
          <li>Step two, continuing the sequence.</li>
          <li>Final step in this ordered list.</li>
        </ol>

        <h4 className="font-semibold mt-3 mb-1 text-body">Task List Example:</h4>
        <ul className="space-y-1.5 my-2">
          <OrgTask status="TODO">Plan the project outline.</OrgTask>
          <OrgTask status="IN-PROGRESS">Develop the first prototype of the feature.</OrgTask>
          <OrgTask status="DONE">Initial user research and persona definition.</OrgTask>
          <OrgTask status="TODO">Write documentation for the API endpoints.</OrgTask>
        </ul>

        <h3 className="text-h3-d font-semibold mt-6 mb-2">Code Blocks</h3>
        <p>Code blocks are rendered using <code className="font-content-mono text-xs p-0.5 bg-bg-ui dark:bg-slate-800 rounded-md mx-px">font-content-mono</code> (JetBrains Mono) for clarity.</p>
        <pre className="bg-bg-ui dark:bg-slate-800 p-4 rounded-md overflow-x-auto text-sm my-3">
          <code className="language-javascript font-content-mono text-text-primary dark:text-slate-100">
{`function greet(name) {
  console.log(\`Hello, \${name}!\`);
}

// Example usage:
greet('OrgDown User');`}
          </code>
        </pre>
        
        <h3 className="text-h3-d font-semibold mt-6 mb-2">Blockquotes</h3>
        <blockquote className="border-l-4 border-border-default dark:border-slate-700 pl-4 italic text-text-secondary dark:text-slate-400 my-3">
            <p>"The essence of Org Mode is its simplicity and power in plain text."</p>
            <footer className="text-xs not-italic mt-1">- A Wise User</footer>
        </blockquote>

        <p className="mt-6 text-xs text-text-secondary dark:text-slate-500">
          This rendering aims to be clean, readable, and true to the structure provided by Org Mode syntax, using the UI guidelines for typography and semantic colors.
        </p>
      </div>
    </SectionShell>
  );
};

export default OrgModeDocumentViewPage;
