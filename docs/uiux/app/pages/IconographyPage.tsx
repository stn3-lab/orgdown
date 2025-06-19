
import React from 'react';
import SectionShell from '../components/common/SectionShell.tsx';
import { 
  HelpCircle, Star, AlertTriangle, CheckCircle, XCircle, Palette, Activity,
  Inbox, FilePlus2, Link2, Tag, Sparkles, Wand, LayoutGrid, Share2, GitFork, FolderKanban, Settings2, CheckSquare, ChevronDown, ChevronRight, User
} from 'lucide-react';

const IconDisplay: React.FC<{ icon: React.ElementType; size: number; label: string; className?: string }> = ({ icon: Icon, size, label, className }) => (
  <div className="flex flex-col items-center text-center p-3 border border-border-subtle dark:border-slate-800 rounded-md bg-bg-base dark:bg-slate-950">
    <Icon size={size} className={`mb-2 ${className || 'text-text-secondary dark:text-slate-400'}`} />
    <span className="text-xs text-text-primary dark:text-slate-100">{label}</span>
    <span className="text-xs text-text-secondary dark:text-slate-400">({size}px)</span>
  </div>
);

const IconColorDisplay: React.FC<{ icon: React.ElementType; label: string; stateClass: string; notes?: string }> = ({ icon: Icon, label, stateClass, notes }) => (
  <div className="flex items-center space-x-3 p-3 border border-border-subtle dark:border-slate-800 rounded-md bg-bg-base dark:bg-slate-950">
    <Icon size={20} className={stateClass} />
    <div>
      <p className="text-sm font-medium text-text-primary dark:text-slate-100">{label}</p>
      {notes && <p className="text-xs text-text-secondary dark:text-slate-400">{notes}</p>}
      <p className="text-xs font-mono text-text-secondary dark:text-slate-400">{stateClass}</p>
    </div>
  </div>
);

const IconographyPage: React.FC = () => {
  const iconSizes = [
    { icon: User, size: 16, label: 'Small' },
    { icon: User, size: 20, label: 'Medium (Default)' },
    { icon: User, size: 24, label: 'Large' },
    { icon: User, size: 32, label: 'X-Large' },
    { icon: User, size: 48, label: 'X-Large (Header/Empty)' },
  ];

  // Note: stateClass for icons needs to include dark mode variants if the text color itself changes,
  // or rely on the parent's dark:text-XXX if the icon color is inherited.
  // Assuming icon colors here are meant to be specific and might not inherit.
  const iconColorStates = [
    { icon: Star, label: 'Default', stateClass: 'text-text-secondary dark:text-slate-400', notes: 'Subtle, for non-interactive or resting states.' },
    { icon: Star, label: 'Hover/Focus', stateClass: 'text-text-primary dark:text-slate-100', notes: 'Indicates interactivity.' },
    { icon: Star, label: 'Active/Selected', stateClass: 'text-brand-primary', notes: 'Confirms selection or current state.' }, // Brand typically same in dark
    { icon: Star, label: 'Disabled', stateClass: 'text-text-disabled dark:text-slate-600 opacity-50', notes: 'Not interactive.' },
    { icon: Star, label: 'AI-Suggested', stateClass: 'text-ai-accent', notes: 'Highlights AI contributions.' }, // AI Accent typically same
    { icon: CheckCircle, label: 'Functional Success', stateClass: 'text-functional-success dark:text-green-500', notes: 'For success indicators.' },
    { icon: XCircle, label: 'Functional Error', stateClass: 'text-functional-error dark:text-red-500', notes: 'For error indicators.' },
    { icon: AlertTriangle, label: 'Functional Warning', stateClass: 'text-functional-warning dark:text-amber-500', notes: 'For warning indicators.' },
  ];
  
  const usagePrinciples = [
    "Consistency is Key: Same action, same icon (e.g., edit is always pencil).",
    "Clarity Over Art: Icon's metaphor must be universally understood. If ambiguous, pair with a text label.",
    "Label When in Doubt: Especially for destructive actions, complex features, or when multiple similar icons are in a toolbar.",
    "Icon and Text Alignment: Vertically align icons with text centerline using Flexbox.",
    "Ensure Clickability: Minimum 44x44px tappable area (via padding).",
    "Communicate State Changes: Use distinct icons for toggled states (e.g., chevron-right/chevron-down).",
    "Keep Animations Minimal: Purposeful and subtle only."
  ];

  const keyIcons = [
    { feature: 'Inbox (Quick Capture)', lucideIcon: Inbox, name: 'Inbox', rationale: 'Universal metaphor for new, unprocessed items.' },
    { feature: 'New Note / New Doc', lucideIcon: FilePlus2, name: 'FilePlus2', rationale: 'Clearly communicates adding a new document.' },
    { feature: 'Link / Bi-Directional Link', lucideIcon: Link2, name: 'Link2', rationale: 'Standard icon for linking.' },
    { feature: 'Tag', lucideIcon: Tag, name: 'Tag', rationale: 'Standard representation for tagging.' },
    { feature: 'AI Assistant / Command', lucideIcon: Sparkles, name: 'Sparkles', rationale: 'Evokes "magic" or intelligent assistance.' },
    { feature: 'Alt AI Assistant', lucideIcon: Wand, name: 'Wand', rationale: 'Alternative for AI, "wand-2" in guidelines.' },
    { feature: 'Canvas / Whiteboard', lucideIcon: LayoutGrid, name: 'LayoutGrid', rationale: 'Represents a freeform space.' },
    { feature: 'Knowledge Graph', lucideIcon: Share2, name: 'Share2', rationale: 'Represents nodes and connections.' },
    { feature: 'Alt Knowledge Graph', lucideIcon: GitFork, name: 'GitFork', rationale: 'Alternative for network graph.' },
    { feature: 'Workspace / Cluster', lucideIcon: FolderKanban, name: 'FolderKanban', rationale: 'Container for a project.' },
    { feature: 'Settings / Preferences', lucideIcon: Settings2, name: 'Settings2', rationale: 'Common and clear for settings.' },
    { feature: 'Task (To-Do)', lucideIcon: CheckSquare, name: 'CheckSquare', rationale: 'Classic representation of a task.' },
    { feature: 'Expand', lucideIcon: ChevronDown, name: 'ChevronDown', rationale: 'Standard for expanded state.' },
    { feature: 'Collapse', lucideIcon: ChevronRight, name: 'ChevronRight', rationale: 'Standard for collapsed state.' },
  ];

  return (
    <SectionShell title="Iconography System" description="Defines the style, sizes, colors, and management of icons using Lucide.">
      
      <div className="p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Icon Style</h3>
        <p className="text-body text-text-secondary dark:text-slate-400">
          OrgDown uses **Line Icons** for a clean, modern, and minimalist aesthetic.
        </p>
        <ul className="list-disc pl-5 mt-2 text-body text-text-secondary dark:text-slate-400 space-y-1">
          <li>**Style**: Line Icons (via Lucide library)</li>
          <li>**Stroke Weight**: 1.5px (Lucide default)</li>
          <li>**Corners & Endpoints**: Rounded (Lucide default)</li>
        </ul>
        <p className="mt-2 text-small text-text-secondary dark:text-slate-400">This style is lightweight, unobtrusive, and matches OrgDown's UI focus on clarity.</p>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Icon Sizing</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">Icons are designed on a 4px base grid. Default size for interactive elements is 20px.</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
          {iconSizes.map(item => <IconDisplay key={item.size} icon={item.icon} size={item.size} label={item.label} />)}
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Icon Colors</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">Icon colors are derived from the established Color Palette to ensure consistency and provide clear feedback.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {iconColorStates.map(item => <IconColorDisplay key={item.label} icon={item.icon} label={item.label} stateClass={item.stateClass} notes={item.notes} />)}
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Icon Library & Assets</h3>
        <ul className="list-disc pl-5 text-body text-text-secondary dark:text-slate-400 space-y-1">
          <li>**Primary Library**: <a href="https://lucide.dev" target="_blank" rel="noopener noreferrer" className="text-brand-primary hover:underline">Lucide</a> (lucide.dev)</li>
          <li>**Format**: SVG (Scalable Vector Graphics)</li>
          <li>**Implementation**: Used as React components from `lucide-react` for tree-shaking and easy customization (size, color, strokeWidth via props).</li>
        </ul>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Usage Principles</h3>
        <ul className="list-disc pl-5 space-y-2 text-body text-text-secondary dark:text-slate-400">
          {usagePrinciples.map(principle => <li key={principle}>{principle}</li>)}
        </ul>
      </div>
      
      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Key Application Icons</h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-4">Preliminary mapping of core OrgDown features to specific Lucide icons.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-small">
            <thead className="text-label text-text-secondary dark:text-slate-400 uppercase">
              <tr>
                <th className="py-2 px-3 font-medium">Feature / Action</th>
                <th className="py-2 px-3 font-medium">Icon</th>
                <th className="py-2 px-3 font-medium">Lucide Name</th>
                <th className="py-2 px-3 font-medium">Rationale</th>
              </tr>
            </thead>
            <tbody className="text-text-primary dark:text-slate-100">
              {keyIcons.map(item => (
                <tr key={item.name} className="border-t border-border-subtle dark:border-slate-800">
                  <td className="py-3 px-3 font-medium">{item.feature}</td>
                  <td className="py-3 px-3"><item.lucideIcon size={20} className="text-text-primary dark:text-slate-100" /></td>
                  <td className="py-3 px-3 font-mono">{item.name}</td>
                  <td className="py-3 px-3">{item.rationale}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </SectionShell>
  );
};

export default IconographyPage;