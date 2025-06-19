

import React, { useState, useEffect } from 'react';
import { ChevronsLeft, ChevronsRight, Sun, Moon, Home, Palette, Type, Image as ImageIcon, Sparkles, LayoutGrid, PaletteIcon as VisualStyleIcon, Columns, Component, Zap, Settings, MousePointerClick, Tags, AppWindow, Share2, Network, ListChecks, SlidersHorizontal, LayoutDashboard, Bot, Brain, BookOpen, Folder, FileText, SearchCheck, BellRing } from 'lucide-react'; // Added FileText, SearchCheck, BellRing

// Page Components
import ColorsPage from './pages/ColorsPage.tsx';
import TypographyPage from './pages/TypographyPage.tsx';
import LogoPage from './pages/LogoPage.tsx';
import IconographyPage from './pages/IconographyPage.tsx';
import SpacingPage from './pages/SpacingPage.tsx';
import VisualStylesPage from './pages/VisualStylesPage.tsx';
import InteractionStatesPage from './pages/InteractionStatesPage.tsx';
import ButtonsPage from './pages/ButtonsPage.tsx';
import FormsPage from './pages/FormsPage.tsx';
import OtherComponentsPage from './pages/OtherComponentsPage.tsx';
import MotionPage from './pages/MotionPage.tsx';
import DesignTokensPage from './pages/DesignTokensPage.tsx';

// PRD Example Pages
import QuickCapturePage from './pages/examples/QuickCapturePage.tsx';
import NoteEditorPage from './pages/examples/NoteEditorPage.tsx';
import KnowledgeGraphPage from './pages/examples/KnowledgeGraphPage.tsx';
import TaskManagementPage from './pages/examples/TaskManagementPage.tsx';
import UserSettingsPage from './pages/examples/UserSettingsPage.tsx';
import CanvasWhiteboardPage from './pages/examples/CanvasWhiteboardPage.tsx';
import AiChatInterfacePage from './pages/examples/AiChatInterfacePage.tsx';
import DailyJournalPage from './pages/examples/DailyJournalPage.tsx';
import FileExplorerPage from './pages/examples/FileExplorerPage.tsx';
import OrgModeDocumentViewPage from './pages/examples/OrgModeDocumentViewPage.tsx';
import AdvancedSearchResultsPage from './pages/examples/AdvancedSearchResultsPage.tsx';
import NotificationsAlertsPage from './pages/examples/NotificationsAlertsPage.tsx';


const NavLink = ({ isActive, onClick, children, icon: Icon, isSidebarOpen }) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center space-x-3 py-2 px-3 rounded-full text-sm font-medium transition-colors duration-150
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900
                ${isActive
                  ? 'bg-brand-primary text-white'
                  : 'text-text-secondary dark:text-slate-400 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:text-text-primary dark:hover:text-slate-100'
                }`}
    aria-current={isActive ? 'page' : undefined}
    title={!isSidebarOpen && typeof children === 'string' ? children : undefined}
  >
    <Icon size={20} className="flex-shrink-0" /> {/* Updated icon size to 20px */}
    {isSidebarOpen && <span className="whitespace-nowrap overflow-hidden text-ellipsis">{children}</span>}
  </button>
);

const App = () => {
  const [darkMode, setDarkMode] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [currentPage, setCurrentPage] = useState('Overview');

  useEffect(() => {
    const isDark = localStorage.getItem('darkMode') === 'true' ||
                   (!('darkMode' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches);
    setDarkMode(isDark);
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleDarkMode = () => {
    const newDarkMode = !darkMode;
    setDarkMode(newDarkMode);
    localStorage.setItem('darkMode', String(newDarkMode));
    if (newDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  const uiGuidelineItems = [
    { name: 'Overview', icon: Home },
    { name: 'Design Tokens', icon: Tags },
    { name: 'Colors', icon: Palette },
    { name: 'Typography', icon: Type },
    { name: 'Logo Usage', icon: ImageIcon },
    { name: 'Iconography', icon: Sparkles },
    { name: 'Spacing & Layout', icon: LayoutGrid },
    { name: 'Visual Styles', icon: VisualStyleIcon },
    { name: 'Interaction States', icon: MousePointerClick },
    { name: 'Buttons', icon: Component },
    { name: 'Forms', icon: Settings }, // Kept Settings for Forms, as it's general
    { name: 'Other Components', icon: Columns },
    { name: 'Motion', icon: Zap },
  ];

  const prdExampleItems = [
    { name: 'Quick Capture / Inbox', icon: Zap },
    { name: 'Note Editor Example', icon: Type },
    { name: 'Knowledge Graph View', icon: Share2 },
    { name: 'Task Management', icon: ListChecks },
    { name: 'User Settings Mockup', icon: SlidersHorizontal },
    { name: 'Canvas Whiteboard Mockup', icon: LayoutDashboard },
    { name: 'AI Chat Interface', icon: Brain },
    { name: 'Daily Journal', icon: BookOpen },
    { name: 'File Explorer', icon: Folder },
    { name: 'Org Mode Document View', icon: FileText },
    { name: 'Advanced Search Results', icon: SearchCheck },
    { name: 'Notifications & Alerts', icon: BellRing },
  ];

  const renderPage = () => {
    switch (currentPage) {
      case 'Overview':
        return <OverviewContent navItems={uiGuidelineItems.filter(item => item.name !== 'Overview')} />;
      case 'Design Tokens':
        return <DesignTokensPage />;
      case 'Colors':
        return <ColorsPage />;
      case 'Typography':
        return <TypographyPage />;
      case 'Logo Usage':
        return <LogoPage />;
      case 'Iconography':
        return <IconographyPage />;
      case 'Spacing & Layout':
        return <SpacingPage />;
      case 'Visual Styles':
        return <VisualStylesPage />;
      case 'Interaction States':
        return <InteractionStatesPage />;
      case 'Buttons':
        return <ButtonsPage />;
      case 'Forms':
        return <FormsPage />;
      case 'Other Components':
        return <OtherComponentsPage />;
      case 'Motion':
        return <MotionPage />;
      // PRD Examples
      case 'Quick Capture / Inbox':
        return <QuickCapturePage />;
      case 'Note Editor Example':
        return <NoteEditorPage />;
      case 'Knowledge Graph View':
        return <KnowledgeGraphPage />;
      case 'Task Management':
        return <TaskManagementPage />;
      case 'User Settings Mockup':
        return <UserSettingsPage />;
      case 'Canvas Whiteboard Mockup':
        return <CanvasWhiteboardPage />;
      case 'AI Chat Interface':
        return <AiChatInterfacePage />;
      case 'Daily Journal':
        return <DailyJournalPage />;
      case 'File Explorer':
        return <FileExplorerPage />;
      case 'Org Mode Document View':
        return <OrgModeDocumentViewPage />;
      case 'Advanced Search Results':
        return <AdvancedSearchResultsPage />;
      case 'Notifications & Alerts':
        return <NotificationsAlertsPage />;
      default:
        return <OverviewContent navItems={uiGuidelineItems.filter(item => item.name !== 'Overview')} />;
    }
  };

  const OverviewContent = ({ navItems }) => (
    <>
      <header className="mb-8">
        <h2 className="text-h2-m md:text-h2-d font-semibold text-text-primary dark:text-slate-100">
          OrgDown Visual UI/UX Guidelines Showcase
        </h2>
        <p className="text-body text-text-secondary dark:text-slate-400 mt-1">
          Welcome! This application provides an interactive demonstration of the core design elements and component specifications for the OrgDown project, as detailed in the <code className="text-xs p-0.5 bg-bg-subtle dark:bg-slate-900 rounded-md">guidelines.md</code> document. It also includes example pages based on the <code className="text-xs p-0.5 bg-bg-subtle dark:bg-slate-900 rounded-md">prd.md</code>.
        </p>
      </header>

      <section className="bg-bg-subtle dark:bg-slate-900 p-6 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">
          Explore the UI/UX Guidelines
        </h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-6">
          All major sections of the visual design guidelines have been implemented. Use the sidebar to navigate and explore interactive examples of:
        </p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 mb-6">
          {navItems.map(item => (
            <li key={item.name} className="flex items-center text-sm text-text-primary dark:text-slate-100">
              <item.icon size={16} className="mr-2 text-brand-primary flex-shrink-0" />
              {item.name}
            </li>
          ))}
        </ul>
        <p className="text-body text-text-secondary dark:text-slate-400">
          Each section provides visual demonstrations and explanations, allowing you to see the design principles in action. This showcase aims to ensure consistency and a high-quality user experience across the OrgDown application.
        </p>
      </section>

      <section className="mt-8 bg-bg-subtle dark:bg-slate-900 p-6 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">
          PRD-Based Example Pages
        </h3>
        <p className="text-body text-text-secondary dark:text-slate-400 mb-6">
          The "PRD Examples" section in the sidebar showcases simplified page mockups demonstrating how the UI guidelines could be applied to realize concepts from the Product Requirement Document.
        </p>
         <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 mb-6">
          {prdExampleItems.map(item => (
            <li key={item.name} className="flex items-center text-sm text-text-primary dark:text-slate-100">
              <item.icon size={16} className="mr-2 text-ai-accent flex-shrink-0" />
              {item.name}
            </li>
          ))}
        </ul>
      </section>
    </>
  );

  return (
    <div className="h-screen bg-bg-base dark:bg-slate-950 text-text-primary dark:text-slate-100">
      <main className="p-4 flex h-full">
        <aside
          className={`transition-all duration-300 ease-in-out bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md p-4 flex flex-col ${isSidebarOpen ? 'w-64' : 'w-20'}`}
          aria-label="Main navigation"
        >
          <div className="flex items-center mb-4">
            <button
              onClick={toggleSidebar}
              className="p-3 rounded-full hover:bg-bg-ui-hover dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900 text-text-primary dark:text-slate-100"
              aria-label={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              style={{ minWidth: '44px', minHeight: '44px' }} // Ensure 44x44 clickable area
            >
              {isSidebarOpen ? <ChevronsLeft size={20} /> : <ChevronsRight size={20} />}
            </button>
            {isSidebarOpen && (
              <h1 className="ml-2 text-xl font-semibold text-text-primary dark:text-slate-100 whitespace-nowrap overflow-hidden text-ellipsis">OrgDown</h1>
            )}
          </div>
          <nav className="mt-2 flex-grow space-y-1 overflow-y-auto">
            {uiGuidelineItems.map(item => (
              <NavLink
                key={item.name}
                isActive={currentPage === item.name}
                onClick={() => setCurrentPage(item.name)}
                icon={item.icon}
                isSidebarOpen={isSidebarOpen}
              >
                {item.name}
              </NavLink>
            ))}
            {/* PRD Examples Section */}
            {isSidebarOpen && (
              <div className="pt-4 mt-4 border-t border-border-default dark:border-slate-700">
                <h2 className="px-3 mb-2 text-xs font-semibold uppercase text-text-secondary dark:text-slate-400 tracking-wider whitespace-nowrap overflow-hidden text-ellipsis">
                  PRD Examples
                </h2>
              </div>
            )}
            {!isSidebarOpen && (
                 <div className="pt-4 mt-4 border-t border-border-default dark:border-slate-700 flex justify-center" title="PRD Examples">
                    <AppWindow size={20} className="text-text-secondary dark:text-slate-400 my-2"/>
                 </div>
            )}
            {prdExampleItems.map(item => (
              <NavLink
                key={item.name}
                isActive={currentPage === item.name}
                onClick={() => setCurrentPage(item.name)}
                icon={item.icon}
                isSidebarOpen={isSidebarOpen}
              >
                {item.name}
              </NavLink>
            ))}
          </nav>
          <div className={`mt-auto flex ${isSidebarOpen ? 'justify-between items-center' : 'justify-center'}`}>
            <button
                onClick={toggleDarkMode}
                className={`p-3 rounded-full text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 hover:bg-bg-ui-hover dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900 ${isSidebarOpen ? 'flex-grow justify-center' : ''}`}
                aria-label={`Switch to ${darkMode ? 'light' : 'dark'} mode`}
                style={{ minHeight: '44px' }}
            >
              <div className="flex items-center">
                {darkMode ? <Sun size={20} /> : <Moon size={20} />}
                {isSidebarOpen && (darkMode ? <span className="ml-2 text-sm whitespace-nowrap overflow-hidden text-ellipsis">Light</span> : <span className="ml-2 text-sm whitespace-nowrap overflow-hidden text-ellipsis">Dark</span>)}
              </div>
            </button>
          </div>
        </aside>

        <div className="flex-1 px-6 md:px-8 overflow-y-auto"> {/* Changed p-6 md:p-8 to px-6 md:px-8 */}
          {renderPage()}
        </div>
      </main>
    </div>
  )
}

export default App;
