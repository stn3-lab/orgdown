
import React, { useState, useRef, useEffect } from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { Archive, Trash2, Edit3, ChevronDown, ChevronUp } from 'lucide-react';

// Local DemoButton for item actions (icon-only, small)
const ActionButton: React.FC<any> = ({
  variant = 'tertiary',
  icon: Icon,
  title,
  'aria-label': ariaLabel,
  onClick,
  className,
  ...props
}) => {
  let baseClasses = "h-8 w-8 rounded-full font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900";

  switch (variant) {
    case 'tertiary':
       baseClasses += ` bg-transparent text-text-secondary dark:text-slate-400 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:text-text-primary dark:hover:text-slate-100 active:bg-slate-300 dark:active:bg-slate-600`;
      break;
    case 'destructive':
      baseClasses += ` text-functional-error dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/[.2] active:bg-red-100 dark:active:bg-red-900/[.3]`;
      break;
  }

   if (props.disabled) {
    baseClasses += " opacity-50 cursor-not-allowed !shadow-none !transform-none";
  }

  return (
    <button
      className={`${baseClasses} ${className}`}
      title={title}
      aria-label={ariaLabel || title}
      onClick={onClick}
      {...props}
    >
      {Icon && <Icon size={16} />}
    </button>
  );
};

interface ItemTag {
  label: string;
  colorClass: string;
}

interface InboxItem {
  id: string;
  text: string;
  date: string;
  tags?: ItemTag[];
}

const MiniTag: React.FC<ItemTag> = ({ label, colorClass }) => {
  let textColorClass = 'text-white'; // Default
  if (colorClass.includes('amber') || colorClass.includes('semantic-todo') || colorClass.includes('yellow') || colorClass.includes('functional-warning')) {
    textColorClass = 'text-black';
  }
  if (colorClass.includes('slate') || colorClass.includes('semantic-done') || colorClass.includes('semantic-canceled')) {
      textColorClass = 'text-white';
  }
   if (colorClass.includes('accents-teal') || colorClass.includes('accents-pink')) {
     textColorClass = 'text-white';
  }


  return (
    <span
      className={`px-2 py-0.5 rounded-full text-xs font-medium ${colorClass} ${textColorClass} whitespace-nowrap`}
      style={{ fontSize: '10px' }}
    >
      {label}
    </span>
  );
};

const InboxItemCard: React.FC<{ item: InboxItem }> = ({ item }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const MAX_SNIPPET_LINES = 3;
  const MAX_SNIPPET_LENGTH = 200;

  const lines = item.text.split('\n');
  const isTextLong = lines.length > MAX_SNIPPET_LINES || item.text.length > MAX_SNIPPET_LENGTH;

  let displayText = item.text;
  if (isTextLong && !isExpanded) {
    if (lines.length > MAX_SNIPPET_LINES) {
      displayText = lines.slice(0, MAX_SNIPPET_LINES).join('\n') + '\n...';
    } else {
      displayText = item.text.substring(0, MAX_SNIPPET_LENGTH) + '...';
    }
  }

  return (
    <div className="group relative bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md p-4 mb-4">
      <div className="absolute top-2 right-2 flex space-x-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-10">
        <ActionButton variant="tertiary" icon={Edit3} title="Process/Edit Item" />
        <ActionButton variant="tertiary" icon={Archive} title="Archive Item" />
        <ActionButton variant="destructive" icon={Trash2} title="Delete Item" />
      </div>

      <p className="text-body text-text-primary dark:text-slate-100 mb-2 whitespace-pre-wrap mr-20">
        {displayText}
      </p>

      {isTextLong && (
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex items-center text-brand-primary dark:text-blue-400 hover:underline text-xs mt-1 font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-primary rounded"
          aria-expanded={isExpanded}
        >
          {isExpanded ? 'Show less' : 'Read more'}
          {isExpanded ? <ChevronUp size={14} className="ml-1" /> : <ChevronDown size={14} className="ml-1" />}
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2 mt-2">
        {item.tags && item.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {item.tags.map(tag => (
              <MiniTag key={tag.label} label={tag.label} colorClass={tag.colorClass} />
            ))}
          </div>
        )}
        <p className="text-xs text-text-secondary dark:text-slate-400">{item.date}</p>
      </div>
    </div>
  );
};

const QuickCapturePage: React.FC = () => {
  const [newItemText, setNewItemText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [inboxItems, setInboxItems] = useState<InboxItem[]>([
    {
      id: '1',
      text: 'Call John about the project deadline.',
      date: '2024-07-14',
      tags: [
        { label: 'Work', colorClass: 'bg-accents-teal dark:bg-accents-teal' },
        { label: 'Urgent', colorClass: 'bg-semantic-priority-high dark:bg-red-400' }
      ]
    },
    {
      id: '2',
      text: 'Idea for OrgDown: Add voice input for quick capture. This could be a game changer for on-the-go note taking.',
      date: '2024-07-14',
      tags: [
        { label: 'OrgDown', colorClass: 'bg-accents-pink dark:bg-accents-pink' },
        { label: 'Feature Idea', colorClass: 'bg-semantic-todo dark:bg-amber-300' }
      ]
    },
    {
      id: '4', // New long item
      text: `This is a very long note designed to test the collapsible text functionality.
It contains multiple paragraphs and lines to ensure that the "Read more" and "Show less" features are properly demonstrated.
Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.
Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.
Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.

This text should initially be truncated, showing only the first few lines or a certain number of characters.
Clicking "Read more" should expand it to show the full content.
And "Show less" should collapse it back.
This is important for managing space in the inbox view when dealing with lengthy captures.
Final line of the long text.`,
      date: '2024-07-16',
      tags: [
        { label: 'Long Text', colorClass: 'bg-semantic-waiting dark:bg-purple-400' },
        { label: 'Testing', colorClass: 'bg-functional-warning dark:bg-amber-500' }
      ]
    },
    {
      id: '3',
      text: 'Remember to buy groceries - milk, eggs, bread.\nAlso, pick up dry cleaning.',
      date: '2024-07-15',
      tags: [
        { label: 'Personal', colorClass: 'bg-accents-amber dark:bg-accents-amber' },
        { label: 'Errands', colorClass: 'bg-semantic-in-progress dark:bg-blue-400' }
      ]
    },
  ]);

  const adjustTextareaHeight = () => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  };

  useEffect(() => {
    adjustTextareaHeight();
  }, [newItemText]);

  const handleSaveItem = () => {
    if (newItemText.trim() === '') return;
    const newItem: InboxItem = {
      id: String(Date.now()),
      text: newItemText.trim(),
      date: new Date().toISOString().split('T')[0],
       tags: Math.random() > 0.5 ? [
          { label: 'Quick Note', colorClass: 'bg-semantic-todo dark:bg-amber-300' },
          Math.random() > 0.5 ? { label: 'Idea', colorClass: 'bg-accents-pink dark:bg-accents-pink' } : { label: 'Task', colorClass: 'bg-semantic-in-progress dark:bg-blue-400' }
      ] : []
    };
    setInboxItems(prevItems => [...prevItems, newItem]);
    setNewItemText('');
    if (textareaRef.current) {
        textareaRef.current.value = '';
        requestAnimationFrame(adjustTextareaHeight);
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setNewItemText(e.target.value);
  };


  return (
    <SectionShell>
      {/* Removed max-w-3xl mx-auto from this div - now full width */}
      <div>
        {/* Inbox Items List - Oldest First means mapping normally */}
        <div className="mb-8">
          {inboxItems.length === 0 ? (
            <div className="text-center py-10 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-sm">
                <p className="text-body text-text-secondary dark:text-slate-400">Your inbox is empty.</p>
                <p className="text-sm text-text-secondary dark:text-slate-500 mt-1">Use the capture area below to add your first thought!</p>
            </div>
          ) : (
            <div>
              {inboxItems.map(item => (
                <InboxItemCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>

        {/* Divider */}
        <hr className="my-6 sm:my-8 border-border-subtle dark:border-slate-800" />

        {/* Quick Capture Input Card */}
        <div className="bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md p-4 sm:p-6 sticky bottom-4 md:bottom-6">
          <textarea
            ref={textareaRef}
            id="quick-capture-input"
            placeholder="Jot down a thought... it saves when you click away."
            value={newItemText}
            onChange={handleTextareaChange}
            onBlur={handleSaveItem}
            rows={1}
            className="w-full bg-transparent dark:bg-transparent text-text-primary dark:text-slate-100 text-body placeholder-text-secondary dark:placeholder-slate-500 focus-visible:outline-none resize-none overflow-y-hidden"
            aria-label="New thought input"
          />
           <p className="text-xs text-text-secondary dark:text-slate-500 mt-2 text-right">
            Shift+Enter for new line. Saves when you click outside.
          </p>
        </div>
      </div>
    </SectionShell>
  );
};
export default QuickCapturePage;
