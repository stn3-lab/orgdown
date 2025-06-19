

import React, { useState } from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { Tag as TagIcon, Link2, Sparkles, Plus, X, Settings2, Bold, Italic, Code, List, ListOrdered } from 'lucide-react';

// Re-using DemoButton styling from ButtonsPage for consistency
const DemoButton: React.FC<any> = ({
  variant = 'primary',
  icon: Icon,
  children,
  className,
  size = 'medium',
  ...props
}) => {
  let baseClasses = "rounded-full text-sm font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950";
  const iconMargin = children ? "mr-2" : "";
  if (size === 'small') baseClasses += " h-8 px-3"; else baseClasses += " h-10 px-6";

  switch (variant) {
    case 'primary': baseClasses += " bg-brand-primary text-white hover:bg-blue-700 active:bg-blue-800 hover:shadow-lg active:shadow-sm hover:-translate-y-0.5 active:translate-y-px"; break;
    case 'secondary': baseClasses += " bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:border-slate-400 dark:hover:border-slate-500 active:bg-slate-300 dark:active:bg-slate-600 hover:shadow-lg active:shadow-sm hover:-translate-y-0.5 active:translate-y-px"; break;
    case 'tertiary': baseClasses += ` bg-transparent text-text-primary dark:text-slate-100 hover:bg-bg-ui-hover dark:hover:bg-slate-700 active:bg-slate-300 dark:active:bg-slate-600 ${size === 'small' ? 'px-2' : 'px-4'} hover:shadow-lg active:shadow-sm hover:-translate-y-0.5 active:translate-y-px`; break;
  }
   if (props.disabled) baseClasses += " opacity-50 cursor-not-allowed !shadow-none !transform-none";
  return (
    <button className={`${baseClasses} ${className}`} {...props}>
      {Icon && <Icon size={size === 'small' ? 16 : 20} className={iconMargin} />}
      {children}
    </button>
  );
};

// Re-using DemoTextInput styling from FormsPage for consistency
const DemoTextInput: React.FC<any> = ({ label, id, className, isTitle = false, ...props }) => {
  const titleClasses = isTitle ? "text-h1-m md:text-h1-d font-bold border-0 bg-transparent dark:bg-transparent px-0 focus-visible:ring-0 placeholder-text-disabled dark:placeholder-slate-600" : "h-10 rounded-xl bg-bg-ui dark:bg-slate-800 text-sm focus-visible:border-brand-primary focus-visible:ring-1 focus-visible:ring-brand-primary focus-visible:border-2";
  const baseClasses = `w-full text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 focus-visible:outline-none transition-colors duration-150 ${titleClasses}`;
  const padding = isTitle ? "" : "px-4";

  return (
    <div className={`w-full ${className}`}>
      {label && !isTitle && (
         <label htmlFor={id} className="block text-label font-medium text-text-primary dark:text-slate-100 mb-1">
            {label}
        </label>
      )}
      <input id={id} className={`${baseClasses} ${padding}`} {...props} />
    </div>
  );
};

// Re-using DemoTag from OtherComponentsPage
const DemoTag: React.FC<{ label: string; colorClass: string; onRemove?: () => void }> = ({ label, colorClass, onRemove }) => {
  let lightText = 'text-white'; let darkText = 'text-black';
  if (colorClass.includes('semantic-todo') || colorClass.includes('accents-amber')) { lightText = 'text-black'; darkText = 'text-black'; }
  else if (colorClass.includes('semantic-done') || colorClass.includes('semantic-canceled')) { lightText = 'text-white'; darkText = 'text-white';}

  return (
    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${colorClass} ${lightText} dark:${darkText} whitespace-nowrap flex items-center group`} style={{ fontSize: '12px' }}>
      {label}
      {onRemove && (
        <button onClick={onRemove} className="ml-1.5 -mr-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Remove tag ${label}`}>
          <X size={12} className={`${lightText} dark:${darkText} hover:opacity-75`} />
        </button>
      )}
    </span>
  );
};

const NoteEditorPage: React.FC = () => {
  const [noteTitle, setNoteTitle] = useState('My Awesome Note on UI Design');
  const [tags, setTags] = useState<{label: string, colorClass: string}[]>([
    { label: 'UI/UX', colorClass: 'bg-accents-teal dark:bg-accents-teal' },
    { label: 'Productivity', colorClass: 'bg-accents-amber dark:bg-accents-amber' },
  ]);
  const [newTag, setNewTag] = useState('');

  const addTag = () => {
    if (newTag.trim() && !tags.find(t => t.label === newTag.trim())) {
      const accentColors = ['bg-accents-teal dark:bg-accents-teal', 'bg-accents-amber dark:bg-accents-amber', 'bg-accents-pink dark:bg-accents-pink'];
      setTags([...tags, { label: newTag.trim(), colorClass: accentColors[tags.length % accentColors.length] }]);
      setNewTag('');
    }
  };
  const removeTag = (tagLabel: string) => {
    setTags(tags.filter(t => t.label !== tagLabel));
  };

  const linkedNotes = [
    { id: 'note2', title: 'Related Ideas on Dark Mode Usability' },
    { id: 'note3', title: 'Brainstorming Session: AI Features' },
  ];

  const aiSuggestions = [
    { type: 'tag', label: 'Design System' },
    { type: 'tag', label: 'User Centered Design' },
    { type: 'note', title: 'Principles of Good UI (Reference)' },
  ];

  const FormattingToolbarButton: React.FC<any> = ({ icon: Icon, label, isActive=false, ...props }) => (
    <button
        className={`p-2 rounded-full ${isActive ? 'bg-brand-primary text-white' : 'text-text-secondary dark:text-slate-400 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:text-text-primary dark:hover:text-slate-100'} focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-primary`}
        title={label}
        aria-label={label}
        {...props}
    >
        <Icon size={18} />
    </button>
  );

  return (
    <div className="flex flex-col md:flex-row h-full max-h-screen">
      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto bg-bg-base dark:bg-slate-950 flex flex-col">
        <SectionShell>
            {/* Editor Card */}
            <div className="bg-bg-subtle dark:bg-slate-900 p-4 rounded-xl shadow-md flex flex-col flex-grow">
                 <DemoTextInput
                    id="note-title"
                    isTitle={true}
                    placeholder="Note Title"
                    value={noteTitle}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNoteTitle(e.target.value)}
                    className="mb-4 flex-shrink-0"
                />

                {/* Simplified Formatting Toolbar */}
                <div className="flex items-center space-x-1 p-2 mb-4 border-b border-border-default dark:border-slate-700 flex-shrink-0">
                    <FormattingToolbarButton icon={Bold} label="Bold" isActive={true} />
                    <FormattingToolbarButton icon={Italic} label="Italic" />
                    <FormattingToolbarButton icon={Code} label="Code" />
                    <div className="h-5 w-px bg-border-default dark:border-slate-700 mx-1"></div>
                    <FormattingToolbarButton icon={List} label="Bullet List" />
                    <FormattingToolbarButton icon={ListOrdered} label="Numbered List" />
                    <div className="h-5 w-px bg-border-default dark:border-slate-700 mx-1"></div>
                    <FormattingToolbarButton icon={Settings2} label="More Options" />
                </div>


                {/* Simulated Rich Text Area */}
                <div className="prose prose-sm sm:prose lg:prose-lg xl:prose-xl dark:prose-invert max-w-none font-content text-body text-text-primary dark:text-slate-100 flex-grow overflow-y-auto">
                    <p>This is a paragraph demonstrating the <strong className="font-bold">default content font (Inter)</strong>. It supports various inline styles like <em className="italic">italics</em>, and <code className="font-content-mono bg-bg-ui dark:bg-slate-800 text-xs p-0.5 rounded-md mx-px">inline code</code>. The goal is to provide a comfortable reading and writing experience.</p>

                    <h2 className="text-h2-d font-semibold mt-6 mb-3">Sub-heading in Note (H2)</h2>
                    <p>Org Mode and Markdown headings will map to the defined type scale. This helps in structuring long-form content effectively.</p>
                    <ul className="list-disc pl-5 space-y-1 my-3">
                        <li>List item one.</li>
                        <li>List item two with some more text to show wrapping.</li>
                        <li>Nested items can also be represented.
                            <ul className="list-circle pl-5 space-y-1 mt-1">
                                <li>Nested item A.</li>
                                <li>Nested item B.</li>
                            </ul>
                        </li>
                    </ul>
                    <p>The canvas typography is designed to be distinct from the UI chrome, allowing users to focus on their thoughts and creative work.</p>

                     <div className="mt-4 p-3 bg-bg-ui dark:bg-slate-800 border-l-4 border-brand-primary dark:border-blue-400 rounded-r-md">
                        <p className="text-sm text-text-primary dark:text-slate-100">This is a blockquote or a callout within the note content, styled distinctively.</p>
                    </div>
                     <p>Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.</p>
                     <p>Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo. Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit, sed quia consequuntur magni dolores eos qui ratione voluptatem sequi nesciunt.</p>
                     <p>Neque porro quisquam est, qui dolorem ipsum quia dolor sit amet, consectetur, adipisci velit, sed quia non numquam eius modi tempora incidunt ut labore et dolore magnam aliquam quaerat voluptatem. Ut enim ad minima veniam, quis nostrum exercitationem ullam corporis suscipit laboriosam, nisi ut aliquid ex ea commodi consequatur?</p>
                     <p>Quis autem vel eum iure reprehenderit qui in ea voluptate velit esse quam nihil molestiae consequatur, vel illum qui dolorem eum fugiat quo voluptas nulla pariatur?</p>
                </div>
            </div>
        </SectionShell>
      </main>

      {/* Inspector Sidebar */}
      <aside className="w-full md:w-80 lg:w-96 bg-bg-subtle dark:bg-slate-900 mx-2 rounded-xl shadow-md overflow-y-auto flex-shrink-0 max-h-screen">
        {/* Changed p-4 to px-4 below */}
        <div className="px-4 space-y-6">
          {/* Tags Section */}
          <div className="pt-4 pb-6 border-b border-border-subtle dark:border-slate-800"> {/* Added pt-4 to compensate for removed parent py */}
            <h3 className="text-small font-semibold uppercase text-text-secondary dark:text-slate-400 mb-3 flex items-center">
              <TagIcon size={16} className="mr-2" /> Tags
            </h3>
            <div className="flex flex-wrap gap-2 mb-3">
              {tags.map(tag => <DemoTag key={tag.label} label={tag.label} colorClass={tag.colorClass} onRemove={() => removeTag(tag.label)} />)}
            </div>
            <div className="flex space-x-2">
              <DemoTextInput
                id="new-tag-input"
                placeholder="Add new tag..."
                value={newTag}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewTag(e.target.value)}
                className="flex-grow text-xs"
                onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') addTag(); }}
              />
              <DemoButton variant="secondary" size="small" onClick={addTag} icon={Plus} aria-label="Add new tag" />
            </div>
          </div>

          {/* Linked Notes Section */}
          <div className="pb-6 border-b border-border-subtle dark:border-slate-800">
            <h3 className="text-small font-semibold uppercase text-text-secondary dark:text-slate-400 mb-3 flex items-center">
              <Link2 size={16} className="mr-2" /> Linked Notes ({linkedNotes.length})
            </h3>
            <ul className="space-y-2">
              {linkedNotes.map(note => (
                <li key={note.id}>
                  <a href="#" className="text-sm text-brand-primary hover:underline block p-2 rounded-md hover:bg-bg-ui-hover dark:hover:bg-slate-800">
                    {note.title}
                  </a>
                </li>
              ))}
            </ul>
            <DemoButton variant="tertiary" size="small" icon={Plus} className="mt-2 text-xs">Link to existing note</DemoButton>
          </div>

          {/* AI Suggestions Section */}
          <div className="pb-4"> {/* Added pb-4 to compensate for removed parent py */}
            <h3 className="text-small font-semibold uppercase text-ai-accent mb-3 flex items-center">
              <Sparkles size={16} className="mr-2" /> AI Suggestions
            </h3>
            <div className="space-y-3">
              {aiSuggestions.map((suggestion, index) => (
                <div key={index} className="p-2 bg-bg-base dark:bg-slate-950 rounded-md border border-ai-accent/[.3] dark:border-purple-500/[.5]">
                  {suggestion.type === 'tag' ? (
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-text-secondary dark:text-slate-400">Suggested Tag: <strong className="text-text-primary dark:text-slate-100">{suggestion.label}</strong></span>
                      <button className="text-xs text-ai-accent hover:underline p-1 -m-1" aria-label={`Add suggested tag ${suggestion.label}`}>Add</button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-text-secondary dark:text-slate-400">Related: <strong className="text-text-primary dark:text-slate-100">{suggestion.title}</strong></span>
                      <button className="text-xs text-ai-accent hover:underline p-1 -m-1" aria-label={`Link to related note ${suggestion.title}`}>Link</button>
                    </div>
                  )}
                </div>
              ))}
              <p className="text-xs text-text-disabled dark:text-slate-600 mt-2 text-center">AI suggestions update as you type...</p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};

export default NoteEditorPage;
