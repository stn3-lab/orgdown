
import React, { useState } from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { Folder as FolderIcon, FileText as FileIcon, Search, List, Grid, UploadCloud, FolderPlus, MoreVertical, Edit3, Trash2, Share2 as ShareIcon, Download } from 'lucide-react';

// Local DemoButton for this page
const DemoButton: React.FC<any> = ({
  variant = 'tertiary',
  icon: Icon,
  children,
  className,
  size = 'medium', // 'small' (32px height) or 'medium' (40px)
  isActive,
  ...props
}) => {
  let baseClasses = "rounded-full text-sm font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950";
  const iconMargin = children ? "mr-1.5" : "";

  if (size === 'small') {
    baseClasses += " h-8 px-2";
  } else {
    baseClasses += " h-10 px-4";
  }

  if (isActive) {
    baseClasses += " bg-brand-primary text-white";
  } else {
    switch (variant) {
      case 'primary': baseClasses += " bg-brand-primary text-white hover:bg-blue-700 active:bg-blue-800"; break;
      case 'secondary': baseClasses += " bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 hover:bg-bg-ui-hover dark:hover:bg-slate-700"; break;
      case 'tertiary': default: baseClasses += " bg-transparent text-text-secondary dark:text-slate-400 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:text-text-primary dark:hover:text-slate-100"; break;
    }
  }
  if (props.disabled) baseClasses += " opacity-50 cursor-not-allowed";

  return (
    <button className={`${baseClasses} ${className}`} {...props} title={props.title || (typeof children === 'string' ? children : undefined)}>
      {Icon && <Icon size={size === 'small' ? 16 : 18} className={iconMargin} />}
      {children}
    </button>
  );
};

// Local ActionButton for item actions (icon-only, small)
const ActionButton: React.FC<any> = ({ icon: Icon, title, onClick, className }) => (
    <button
      className={`h-8 w-8 rounded-full font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900 bg-transparent text-text-secondary dark:text-slate-400 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:text-text-primary dark:hover:text-slate-100 ${className}`}
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      {Icon && <Icon size={16} />}
    </button>
  );


interface FileSystemItem {
  id: string;
  name: string;
  type: 'folder' | 'file';
  lastModified: string;
  size?: string; // Only for files
}

const initialItems: FileSystemItem[] = [
  { id: 'f1', name: 'Project Alpha', type: 'folder', lastModified: '2024-07-15' },
  { id: 'f2', name: 'Meeting Notes', type: 'folder', lastModified: '2024-07-14' },
  { id: 'doc1', name: 'UI Guidelines Draft.md', type: 'file', lastModified: '2024-07-16', size: '128 KB' },
  { id: 'doc2', name: 'Brainstorming Session.org', type: 'file', lastModified: '2024-07-12', size: '64 KB' },
  { id: 'f3', name: 'Research Papers', type: 'folder', lastModified: '2024-07-10' },
  { id: 'img1', name: 'Moodboard.png', type: 'file', lastModified: '2024-07-09', size: '2.3 MB' },
];

const FileItemRow: React.FC<{ item: FileSystemItem }> = ({ item }) => (
  <tr className="border-b border-border-subtle dark:border-slate-800 hover:bg-bg-ui-hover dark:hover:bg-slate-700/50 group transition-colors duration-100">
    <td className="px-4 py-3 text-sm text-text-primary dark:text-slate-100">
      <div className="flex items-center">
        {item.type === 'folder'
          ? <FolderIcon size={20} className="mr-3 text-accents-amber dark:text-amber-500 flex-shrink-0" />
          : <FileIcon size={20} className="mr-3 text-brand-primary dark:text-blue-400 flex-shrink-0" />}
        <span className="truncate">{item.name}</span>
      </div>
    </td>
    <td className="px-4 py-3 text-sm text-text-secondary dark:text-slate-400 hidden md:table-cell">{item.lastModified}</td>
    <td className="px-4 py-3 text-sm text-text-secondary dark:text-slate-400 hidden sm:table-cell">{item.size || '—'}</td>
    <td className="px-4 py-3 text-right">
      <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex justify-end">
        <ActionButton icon={Edit3} title="Rename" />
        <ActionButton icon={ShareIcon} title="Share" />
        <ActionButton icon={Download} title="Download" />
        <ActionButton icon={Trash2} title="Delete" />
      </div>
       <div className="opacity-100 group-hover:opacity-0 transition-opacity duration-150"> {/* Show MoreVertical by default */}
         <ActionButton icon={MoreVertical} title="More options" />
       </div>
    </td>
  </tr>
);


const FileExplorerPage: React.FC = () => {
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredItems = initialItems.filter(item =>
    item.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <SectionShell>
      <div className="flex flex-col h-full bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md overflow-hidden">
        {/* Toolbar */}
        <div className="p-3 sm:p-4 border-b border-border-default dark:border-slate-700 bg-bg-base dark:bg-slate-950 flex-shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-grow max-w-xs">
              <input
                type="text"
                placeholder="Search files & folders..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-10 w-full pl-10 pr-4 rounded-full bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 text-sm focus-visible:outline-none focus-visible:border-brand-primary focus-visible:ring-1 focus-visible:ring-brand-primary"
                aria-label="Search files and folders"
              />
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary dark:text-slate-400" />
            </div>
            <div className="flex items-center space-x-1">
              <DemoButton icon={List} title="List View" size="small" isActive={viewMode === 'list'} onClick={() => setViewMode('list')} />
              <DemoButton icon={Grid} title="Grid View" size="small" isActive={viewMode === 'grid'} onClick={() => setViewMode('grid')} />
              <div className="h-6 w-px bg-border-default dark:border-slate-700 mx-1"></div>
              <DemoButton icon={FolderPlus} title="New Folder" size="small" />
              <DemoButton icon={UploadCloud} title="Upload Files" size="small" />
            </div>
          </div>
        </div>

        {/* File List / Grid Area */}
        <div className="flex-grow overflow-y-auto">
          {viewMode === 'list' ? (
            <table className="w-full text-left">
              <thead className="sticky top-0 bg-bg-subtle dark:bg-slate-900 z-10">
                <tr className="border-b border-border-default dark:border-slate-700">
                  <th className="px-4 py-2 text-xs font-semibold uppercase text-text-secondary dark:text-slate-400 tracking-wider">Name</th>
                  <th className="px-4 py-2 text-xs font-semibold uppercase text-text-secondary dark:text-slate-400 tracking-wider hidden md:table-cell">Last Modified</th>
                  <th className="px-4 py-2 text-xs font-semibold uppercase text-text-secondary dark:text-slate-400 tracking-wider hidden sm:table-cell">Size</th>
                  <th className="px-4 py-2 text-xs font-semibold uppercase text-text-secondary dark:text-slate-400 tracking-wider text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map(item => <FileItemRow key={item.id} item={item} />)}
              </tbody>
            </table>
          ) : (
            // Grid View (Simplified)
            <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {filteredItems.map(item => (
                <div key={item.id} className="group relative bg-bg-base dark:bg-slate-950 rounded-lg p-3 shadow-sm border border-border-default dark:border-slate-700 text-center hover:shadow-md hover:border-brand-primary dark:hover:border-blue-400 transition-all cursor-pointer">
                  {item.type === 'folder'
                    ? <FolderIcon size={40} className="mx-auto mb-2 text-accents-amber dark:text-amber-500" />
                    : <FileIcon size={40} className="mx-auto mb-2 text-brand-primary dark:text-blue-400" />}
                  <p className="text-xs font-medium text-text-primary dark:text-slate-100 truncate mt-1">{item.name}</p>
                  <p className="text-xs text-text-secondary dark:text-slate-500">{item.size || 'Folder'}</p>
                   <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                     <ActionButton icon={MoreVertical} title="More options" />
                   </div>
                </div>
              ))}
            </div>
          )}
           {filteredItems.length === 0 && (
            <div className="p-8 text-center text-text-secondary dark:text-slate-400">
                No items match your search or this folder is empty.
            </div>
           )}
        </div>

        {/* Footer Info (Optional) */}
        <div className="p-3 border-t border-border-default dark:border-slate-700 bg-bg-base dark:bg-slate-950 text-xs text-text-secondary dark:text-slate-400 text-center flex-shrink-0">
          Showing {filteredItems.length} of {initialItems.length} items.
        </div>
      </div>
    </SectionShell>
  );
};

export default FileExplorerPage;
