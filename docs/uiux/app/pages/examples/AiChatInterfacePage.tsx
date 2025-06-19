
import React, { useState, useRef, useEffect } from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { Send, CornerDownLeft, Sparkles, Loader2 } from 'lucide-react';

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'ai';
  timestamp: string;
}

// Local DemoButton for this page
const DemoButton: React.FC<any> = ({
  icon: Icon,
  children,
  className,
  loading,
  ...props
}) => {
  let baseClasses = "h-10 px-4 rounded-full text-sm font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950";
  const iconMargin = children ? "mr-2" : "";
  baseClasses += " bg-brand-primary text-white hover:bg-blue-700 active:bg-blue-800";
  if (props.disabled) baseClasses += " opacity-50 cursor-not-allowed";

  return (
    <button className={`${baseClasses} ${className}`} {...props}>
      {Icon && <Icon size={20} className={`${iconMargin} ${loading ? 'animate-spin' : ''}`} />}
      {children}
    </button>
  );
};


const AiChatInterfacePage: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([
    { id: '1', text: 'Hello! How can I help you organize your thoughts today?', sender: 'ai', timestamp: '10:00 AM' },
    { id: '2', text: 'Can you help me brainstorm ideas for my new project on sustainable urban planning?', sender: 'user', timestamp: '10:01 AM' },
    { id: '3', text: 'Of course! Let\'s break that down. What are the core goals of your project? Are there specific areas like green transportation, waste management, or renewable energy you want to focus on?', sender: 'ai', timestamp: '10:02 AM' },
  ]);
  const [newMessage, setNewMessage] = useState('');
  const [isAiTyping, setIsAiTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isAiTyping]);

  const handleSendMessage = () => {
    if (newMessage.trim() === '') return;

    const userMessage: Message = {
      id: String(Date.now()),
      text: newMessage.trim(),
      sender: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages(prev => [...prev, userMessage]);
    setNewMessage('');
    setIsAiTyping(true);

    // Simulate AI response
    setTimeout(() => {
      const aiResponse: Message = {
        id: String(Date.now() + 1),
        text: `That's an interesting topic! Regarding "${userMessage.text.substring(0,20)}...", have you considered exploring innovative uses of [related concept] or the impact of [another concept]? We could also look into case studies from cities like [City A] or [City B].`,
        sender: 'ai',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages(prev => [...prev, aiResponse]);
      setIsAiTyping(false);
    }, 2000 + Math.random() * 2000);
  };

  return (
    <SectionShell>
      <div className="flex flex-col h-full bg-bg-base dark:bg-slate-950 rounded-xl shadow-md overflow-hidden">
        {/* Chat Messages Area */}
        <div className="flex-grow p-4 space-y-4 overflow-y-auto">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-xs md:max-w-md lg:max-w-lg p-3 rounded-2xl ${
                msg.sender === 'user'
                  ? 'bg-brand-primary text-white rounded-br-none'
                  : 'bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 rounded-bl-none'
              }`}>
                {msg.sender === 'ai' && (
                  <div className="flex items-center text-xs text-ai-accent mb-1">
                    <Sparkles size={14} className="mr-1 " />
                    OrgDown AI
                  </div>
                )}
                <p className="text-sm whitespace-pre-wrap">{msg.text}</p>
                <p className={`text-xs mt-1 ${msg.sender === 'user' ? 'text-blue-200 text-right' : 'text-text-secondary dark:text-slate-500 text-left'}`}>
                  {msg.timestamp}
                </p>
              </div>
            </div>
          ))}
          {isAiTyping && (
            <div className="flex justify-start">
              <div className="max-w-xs p-3 rounded-2xl bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 rounded-bl-none">
                <div className="flex items-center">
                  <Loader2 size={16} className="animate-spin text-ai-accent mr-2" />
                  <span className="text-sm text-text-secondary dark:text-slate-400">AI is thinking...</span>
                </div>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 border-t border-border-default dark:border-slate-700 bg-bg-subtle dark:bg-slate-900">
          <div className="flex items-center space-x-2">
            <textarea
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder="Ask OrgDown AI..."
              rows={1}
              className="flex-grow p-3 rounded-xl bg-bg-base dark:bg-slate-950 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 text-sm focus-visible:outline-none focus-visible:border-brand-primary focus-visible:ring-1 focus-visible:ring-brand-primary resize-none"
              aria-label="Chat input"
            />
            <DemoButton
              onClick={handleSendMessage}
              disabled={!newMessage.trim() || isAiTyping}
              icon={isAiTyping ? Loader2 : Send}
              loading={isAiTyping}
              title="Send Message"
            />
          </div>
           <p className="text-xs text-text-secondary dark:text-slate-500 mt-2">
            Shift+Enter for new line.
          </p>
        </div>
      </div>
    </SectionShell>
  );
};

export default AiChatInterfacePage;
