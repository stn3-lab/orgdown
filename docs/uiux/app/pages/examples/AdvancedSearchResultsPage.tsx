
import React, { useState } from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { Search, Filter, Settings2, FileText, ListChecks, Link as LinkIcon, Sparkles, Tag, ChevronLeft, ChevronRight } from 'lucide-react';

// Local DemoButton for this page
const DemoButton: React.FC<any> = ({ variant = 'secondary', icon: Icon, children, className, size = 'medium', ...props }) => {
  let baseClasses = "rounded-full text-sm font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950";
  const iconMargin = children ? "mr-2" : "";
  if (size === 'small') baseClasses += " h-8 px-3"; else baseClasses += " h-10 px-6";

  switch (variant) {
    case 'primary': baseClasses += " bg-brand-primary text-white hover:bg-blue-700"; break;
    case 'secondary': default: baseClasses += " bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 hover:bg-bg-ui-hover dark:hover:bg-slate-700"; break;
  }
  if (props.disabled) baseClasses += " opacity-50 cursor-not-allowed";
  return (
    <button className={`${baseClasses} ${className}`} {...props}>
      {Icon && <Icon size={size === 'small' ? 16 : 18} className={iconMargin} />}
      {children}
    </button>
  );
};

// Simplified local Tag component
const DemoTagDisplay: React.FC<{ label: string; colorClass: string }> = ({ label, colorClass }) => {
  let textColor = 'text-white';
  if (colorClass.includes('amber') || colorClass.includes('semantic-todo')) textColor = 'text-black dark:text-black';
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${colorClass} ${textColor}`} style={{ fontSize: '10px' }}>
      {label}
    </span>
  );
};

interface SearchResultItem {
  id: string;
  type: 'Note' | 'Task' | 'Web Clip';
  title: string;
  snippet: string;
  tags: { label: string; colorClass: string }[];
  lastModified: string;
}

const mockResults: SearchResultItem[] = [
  { id: '1', type: 'Note', title: 'Brainstorming: AI Features for OrgDown', snippet: 'Explored potential AI integrations like summarization, task generation from notes, and smart linking...', tags: [{label: 'AI', colorClass: 'bg-ai-accent'}, {label: 'OrgDown', colorClass: 'bg-accents-pink'}], lastModified: '2024-07-15' },
  { id: '2', type: 'Task', title: 'Implement Search Filter UI', snippet: 'Design and develop filter controls for search results page (type, tags, date).', tags: [{label: 'UI/UX', colorClass: 'bg-accents-teal'}, {label: 'Development', colorClass: 'bg-semantic-in-progress dark:bg-blue-400'}], lastModified: '2024-07-16' },
  { id: '3', type: 'Web Clip', title: 'Article: Best Practices for Second Brain Apps', snippet: 'Key takeaways include effortless capture, flexible organization, and robust search capabilities...', tags: [{label: 'Research', colorClass: 'bg-accents-amber'}], lastModified: '2024-07-12' },
  { id: '4', type: 'Note', title: 'Meeting Notes: Project Phoenix Kickoff', snippet: 'Discussed project goals, timelines, and initial task assignments. Key stakeholders identified...', tags: [{label: 'Meeting', colorClass: 'bg-semantic-done dark:bg-slate-500'}], lastModified: '2024-07-10' },
];

const ResultItemCard: React.FC<{ item: SearchResultItem }> = ({ item }) => {
  const IconComponent = item.type === 'Note' ? FileText : item.type === 'Task' ? ListChecks : LinkIcon;
  const iconColor = item.type === 'Note' ? 'text-brand-primary dark:text-blue-400' : item.type === 'Task' ? 'text-semantic-in-progress dark:text-blue-400' : 'text-accents-teal';

  return (
    <div className="bg-bg-subtle dark:bg-slate-900 p-4 rounded-xl shadow-md hover:shadow-lg transition-shadow duration-150 border border-border-default dark:border-slate-700">
      <div className="flex items-start mb-2">
        <IconComponent size={20} className={`mr-2 mt-0.5 flex-shrink-0 ${iconColor}`} />
        <h3 className="text-body font-semibold text-text-primary dark:text-slate-100 hover:text-brand-primary dark:hover:text-blue-400 cursor-pointer">{item.title}</h3>
      </div>
      <p className="text-sm text-text-secondary dark:text-slate-400 mb-3 line-clamp-2">{item.snippet}</p>
      <div className="flex flex-wrap items-center gap-2">
        {item.tags.map(tag => <DemoTagDisplay key={tag.label} {...tag} />)}
        <span className="text-xs text-text-disabled dark:text-slate-500 ml-auto flex-shrink-0">{item.lastModified}</span>
      </div>
    </div>
  );
};


const AdvancedSearchResultsPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('OrgDown AI features');
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = 5; // Mock total pages

  return (
    <SectionShell>
      <div className="flex flex-col h-full">
        {/* Search Bar and Filters */}
        <div className="p-4 bg-bg-subtle dark:bg-slate-900 rounded-t-xl shadow-md border-b border-border-default dark:border-slate-800 flex-shrink-0">
          <div className="flex items-center space-x-2 mb-3">
            <div className="relative flex-grow">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search your knowledge base..."
                className="h-12 w-full pl-12 pr-4 rounded-full bg-bg-base dark:bg-slate-950 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 text-base focus-visible:outline-none focus-visible:border-brand-primary focus-visible:ring-2 focus-visible:ring-brand-primary"
                aria-label="Search input"
              />
              <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary dark:text-slate-400" />
            </div>
            <DemoButton variant="primary" className="h-12 w-12 !p-0" aria-label="Search"><Search size={20}/></DemoButton>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <DemoButton icon={Filter} size="small">Filters</DemoButton>
            {/* Mocked filter controls */}
            <select className="h-8 px-3 rounded-full bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 text-xs focus-visible:outline-none focus-visible:border-brand-primary">
              <option>Type: All</option>
              <option>Type: Note</option>
              <option>Type: Task</option>
              <option>Type: Web Clip</option>
            </select>
            <select className="h-8 px-3 rounded-full bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 text-xs focus-visible:outline-none focus-visible:border-brand-primary">
              <option>Tags: Any</option>
              <option>Tags: UI/UX</option>
              <option>Tags: AI</option>
            </select>
            <DemoButton icon={Settings2} size="small" variant="tertiary">Advanced</DemoButton>
          </div>
        </div>

        {/* Results Area */}
        <div className="flex-grow overflow-y-auto p-4 space-y-4 bg-bg-base dark:bg-slate-950 rounded-b-xl">
          {/* AI Summary Section */}
          <div className="p-4 bg-ai-accent/10 dark:bg-purple-500/10 border border-ai-accent/30 dark:border-purple-500/50 rounded-xl">
            <div className="flex items-center text-ai-accent mb-2">
              <Sparkles size={18} className="mr-2" />
              <h3 className="text-body font-semibold">AI Summary & Related Concepts</h3>
            </div>
            <p className="text-sm text-text-primary dark:text-slate-100">
              Based on your query for "{searchTerm}", key themes emerging include AI-driven note summarization, intelligent task management, and knowledge graph enhancements. You might also be interested in exploring natural language processing for capture and semantic search capabilities.
            </p>
          </div>

          {/* Search Results List */}
          <div className="space-y-3">
            {mockResults.map(item => <ResultItemCard key={item.id} item={item} />)}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-center pt-4 mt-4 border-t border-border-subtle dark:border-slate-800">
            <DemoButton
              size="small"
              variant="tertiary"
              icon={ChevronLeft}
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            >
              Previous
            </DemoButton>
            <span className="text-sm text-text-secondary dark:text-slate-400 mx-3">
              Page {currentPage} of {totalPages}
            </span>
            <DemoButton
              size="small"
              variant="tertiary"
              icon={ChevronRight}
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
            >
              Next
            </DemoButton>
          </div>
        </div>
      </div>
    </SectionShell>
  );
};

export default AdvancedSearchResultsPage;
