
import React from 'react';
import SectionShell from '../components/common/SectionShell.tsx';
import { X } from 'lucide-react';

// Local Helper Button for Card Actions
const CardActionButton: React.FC<{children: React.ReactNode, className?: string}> = ({children, className}) => (
  <button className={`h-10 px-6 rounded-full text-sm font-semibold bg-brand-primary text-white hover:bg-blue-700 active:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 ${className || ''}`}>
    {children}
  </button>
);

// Local Helper Button for Modal Actions
const ModalButton: React.FC<{variant: 'primary' | 'secondary', children: React.ReactNode, onClick?: () => void}> = ({variant, children, onClick}) => {
  let classes = "h-10 px-6 rounded-full text-sm font-semibold flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950";
  if (variant === 'primary') {
    classes += " bg-brand-primary text-white hover:bg-blue-700 active:bg-blue-800";
  } else {
    classes += " bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 hover:bg-bg-ui-hover dark:hover:bg-slate-700";
  }
  return <button className={classes} onClick={onClick}>{children}</button>;
};

interface CardProps {
  title?: string;
  interactive?: boolean;
  children: React.ReactNode;
}

const DemoCard: React.FC<CardProps> = ({ title, interactive, children }) => {
  const baseClasses = "bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md overflow-hidden";
  const interactiveClasses = interactive
    ? "transition-all duration-150 hover:shadow-lg active:shadow-sm hover:-translate-y-0.5 active:translate-y-px cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
    : "";

  const content = (
    <>
      {title && (
        <div className="p-6 border-b border-border-subtle dark:border-slate-800">
          <h4 className="text-h3-d font-semibold text-text-primary dark:text-slate-100">{title}</h4>
        </div>
      )}
      <div className="p-6">
        {children}
      </div>
    </>
  );

  if (interactive) {
    return (
      <button className={`text-left w-full ${baseClasses} ${interactiveClasses}`}>
        {content}
      </button>
    );
  }

  return (
    <div className={`${baseClasses} ${interactiveClasses}`}>
      {content}
    </div>
  );
};

interface TagProps {
  label: string;
  colorClass: string; // e.g., 'bg-semantic-todo dark:bg-amber-300'
  textColorClassLight?: string;
  textColorClassDark?: string;
}

const DemoTag: React.FC<TagProps> = ({ label, colorClass, textColorClassLight, textColorClassDark }) => {

  // Determine text color based on light/dark mode for the tag itself
  // Default to white text for light mode, black text for dark mode if specifics aren't given
  // However, many semantic colors need specific text colors.
  let lightText = textColorClassLight || 'text-white';
  let darkText = textColorClassDark || 'text-black'; // A common safe default for dark tags

  // Specific overrides based on typical contrast needs against semantic colors
  if (colorClass.includes('semantic-todo') || colorClass.includes('accents-amber') || colorClass.includes('functional-warning')) {
    lightText = 'text-black'; darkText = 'text-black'; // Amber/Yellow light/dark variants usually need black text
  } else if (colorClass.includes('semantic-done') || colorClass.includes('semantic-canceled')) {
    lightText = 'text-white'; darkText = 'text-white'; // Slate-500 needs white text
  } else if (colorClass.includes('semantic-in-progress')) { // Blue-500 / Blue-400
    lightText = 'text-white'; darkText = 'text-white';
  } else if (colorClass.includes('semantic-waiting')) { // Purple-500 / Purple-400
    lightText = 'text-white'; darkText = 'text-white';
  } else if (colorClass.includes('semantic-priority-high') || colorClass.includes('semantic-overdue')) { // Red-500 / Red-400/500
    lightText = 'text-white'; darkText = 'text-white';
  } else if (colorClass.includes('accents-teal') || colorClass.includes('accents-pink')) {
     lightText = 'text-white'; darkText = 'text-white'; // Assuming these don't change in dark and white text is fine
  } else if (colorClass.includes('functional-success') || colorClass.includes('functional-error')) {
     lightText = 'text-white'; darkText = 'text-white';
  }

  const finalTextColorClass = `${lightText} dark:${darkText}`;

  return (
    <span
      className={`px-3 py-1 rounded-full text-xs font-semibold ${colorClass} ${finalTextColorClass} whitespace-nowrap`}
      style={{ fontSize: '12px' }}
    >
      {label}
    </span>
  );
};

const OtherComponentsPage: React.FC = () => {
  const cardSpecs = [
    { property: 'Background', value: 'bg-subtle dark:bg-slate-900' },
    { property: 'Border Radius', value: 'rounded-xl (12px)' },
    { property: 'Padding', value: 'space-6 (24px)' },
    { property: 'Shadow', value: 'shadow-md' },
  ];

  const tagSpecs = [
    { property: 'Background', value: 'Contextual (e.g., semantic colors with dark variants)' },
    { property: 'Text Color', value: 'Sufficient contrast with background (light/dark)' },
    { property: 'Border Radius', value: 'rounded-full (9999px)' },
    { property: 'Padding', value: 'py-1 (4px), px-3 (12px)' },
    { property: 'Font Style', value: '12px SemiBold (text-xs font-semibold)' },
  ];

  const semanticTags = [
    { label: 'TODO', colorClass: 'bg-semantic-todo dark:bg-amber-300' },
    { label: 'IN-PROGRESS', colorClass: 'bg-semantic-in-progress dark:bg-blue-400' },
    { label: 'DONE', colorClass: 'bg-semantic-done dark:bg-slate-500' }, // Slate 500 for both
    { label: 'WAITING', colorClass: 'bg-semantic-waiting dark:bg-purple-400' },
    { label: 'CANCELED', colorClass: 'bg-semantic-canceled dark:bg-slate-500' }, // Slate 500 for both
    { label: 'HIGH PRIORITY', colorClass: 'bg-semantic-priority-high dark:bg-red-400' },
    { label: 'OVERDUE', colorClass: 'bg-semantic-overdue dark:bg-red-500' },
  ];

  const accentTags = [ // Assuming accents don't change in dark mode as per current config
    { label: 'Teal Accent', colorClass: 'bg-accents-teal' },
    { label: 'Amber Accent', colorClass: 'bg-accents-amber' },
    { label: 'Pink Accent', colorClass: 'bg-accents-pink' },
  ];

  const functionalTags = [
     { label: 'Success', colorClass: 'bg-functional-success dark:bg-green-500' },
     { label: 'Error', colorClass: 'bg-functional-error dark:bg-red-500' },
     { label: 'Warning', colorClass: 'bg-functional-warning dark:bg-amber-500' },
  ];

  const modalSpecs = [
    { property: 'Overlay Background', value: 'rgba(0, 0, 0, 0.5)' },
    { property: 'Modal Card Background', value: 'bg-base dark:bg-slate-950' },
    { property: 'Border Radius', value: 'rounded-xl (12px)' },
    { property: 'Shadow', value: 'shadow-xl (Layer 3)' },
    { property: 'Max Width (Standard)', value: '560px' },
    { property: 'Action Bar', value: 'Buttons right-aligned, primary action rightmost.' },
  ];

  return (
    <SectionShell title="Other Components" description="Specifications for Cards, Tags/Badges, and Modals (Guideline Sections 10.3, 10.4, 10.5).">

      {/* Cards Section */}
      <div className="p-6 bg-bg-base dark:bg-slate-950 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Cards (10.3)</h3>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          Primary containers for content, forming the "Workspace" layer.
        </p>
        <div className="grid md:grid-cols-2 gap-6 items-start">
          <DemoCard title="Standard Content Card">
            <p className="text-body text-text-secondary dark:text-slate-400">This is a standard card. It contains content and follows the defined styling for background, padding, border radius, and shadow.</p>
            <CardActionButton className="mt-4">Card Action</CardActionButton>
          </DemoCard>
          <DemoCard title="Interactive Card (e.g., Link)" interactive>
            <p className="text-body text-text-secondary dark:text-slate-400">This card behaves like a button or link. Hover or focus on it to see interaction states like lift and focus ring. Click to see active state.</p>
             <p className="mt-2 text-brand-primary text-sm font-medium">Learn more &rarr;</p>
          </DemoCard>
        </div>
        <div className="mt-6">
          <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-2">Card Specifications:</h4>
          <ul className="list-disc pl-5 space-y-1 text-small text-text-secondary dark:text-slate-400">
            {cardSpecs.map(spec => <li key={spec.property}><strong>{spec.property}:</strong> <code className="text-xs p-0.5 bg-bg-subtle dark:bg-slate-900 rounded">{spec.value}</code></li>)}
          </ul>
        </div>
      </div>

      {/* Tags/Badges Section */}
      <div className="mt-8 p-6 bg-bg-base dark:bg-slate-950 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Tags / Badges (10.4)</h3>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          Used for displaying metadata like categories, priorities, or task statuses.
        </p>
        <div className="mb-4">
            <h4 className="text-body font-medium text-text-primary dark:text-slate-100 mb-2">Semantic & Status Tags:</h4>
            <div className="flex flex-wrap gap-2">
                {semanticTags.map(tag => <DemoTag key={tag.label} {...tag} />)}
            </div>
        </div>
        <div className="mb-4">
            <h4 className="text-body font-medium text-text-primary dark:text-slate-100 mb-2">Accent Tags:</h4>
            <div className="flex flex-wrap gap-2">
                {accentTags.map(tag => <DemoTag key={tag.label} {...tag} />)}
            </div>
        </div>
         <div className="mb-4">
            <h4 className="text-body font-medium text-text-primary dark:text-slate-100 mb-2">Functional Tags (example):</h4>
            <div className="flex flex-wrap gap-2">
                {functionalTags.map(tag => <DemoTag key={tag.label} {...tag} />)}
            </div>
        </div>
        <div className="mt-6">
          <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-2">Tag Specifications:</h4>
          <ul className="list-disc pl-5 space-y-1 text-small text-text-secondary dark:text-slate-400">
            {tagSpecs.map(spec => <li key={spec.property}><strong>{spec.property}:</strong> <code className="text-xs p-0.5 bg-bg-subtle dark:bg-slate-900 rounded">{spec.value}</code></li>)}
          </ul>
        </div>
      </div>

      {/* Modals Section (Static Representation) */}
      <div className="mt-8 p-6 bg-bg-base dark:bg-slate-950 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Modals (10.5 - Static Representation)</h3>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          "Moment" layer components for focused tasks, blocking main workspace interaction. This is a visual mock-up.
        </p>

        <div className="relative h-[450px] bg-bg-ui dark:bg-slate-800 rounded-lg overflow-hidden border border-border-default dark:border-slate-700">
          {/* Overlay */}
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center p-4">
            {/* Modal Card */}
            <div className="bg-bg-base dark:bg-slate-950 rounded-xl shadow-xl w-full max-w-md flex flex-col" style={{ maxWidth: '560px' }}>
              {/* Modal Header */}
              <div className="p-6 flex justify-between items-center border-b border-border-subtle dark:border-slate-800">
                <h2 className="text-h2-d font-semibold text-text-primary dark:text-slate-100">Modal Title</h2>
                <button
                  className="p-3 -m-3 rounded-full hover:bg-bg-ui-hover dark:hover:bg-slate-700 text-text-secondary dark:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary dark:focus-visible:ring-offset-slate-950"
                  aria-label="Close modal"
                  style={{ minWidth: '44px', minHeight: '44px' }}
                >
                  <X size={20} />
                </button>
              </div>
              {/* Modal Content */}
              <div className="p-6 space-y-4 flex-grow">
                <p className="text-body text-text-secondary dark:text-slate-400">
                  This is the main content area of the modal. It can contain forms, information, or any other elements required for the focused task.
                </p>
                <div className="p-4 bg-bg-subtle dark:bg-slate-900 rounded-md border border-border-default dark:border-slate-700">
                  <p className="text-sm text-text-primary dark:text-slate-100">Example: An important message or input fields could go here.</p>
                </div>
              </div>
              {/* Modal Footer / Action Bar */}
              <div className="p-6 flex justify-end space-x-3 border-t border-border-subtle dark:border-slate-800">
                <ModalButton variant="secondary">Cancel</ModalButton>
                <ModalButton variant="primary">Confirm Action</ModalButton>
              </div>
            </div>
          </div>
        </div>
         <div className="mt-6">
          <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-2">Modal Specifications:</h4>
          <ul className="list-disc pl-5 space-y-1 text-small text-text-secondary dark:text-slate-400">
            {modalSpecs.map(spec => <li key={spec.property}><strong>{spec.property}:</strong> <code className="text-xs p-0.5 bg-bg-subtle dark:bg-slate-900 rounded">{spec.value}</code></li>)}
          </ul>
        </div>
      </div>

    </SectionShell>
  );
};

export default OtherComponentsPage;
