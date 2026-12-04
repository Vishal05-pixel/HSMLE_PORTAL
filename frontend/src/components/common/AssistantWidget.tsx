import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Bot, User, Sparkles, Loader2 } from 'lucide-react';
import { api } from '../../services/api';
import { useNavigate } from 'react-router-dom';

const renderAssistantContent = (content: string): React.ReactNode =>
  content.split(/(\*\*[\s\S]+?\*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${part}-${index}`} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }

    return <React.Fragment key={`${part}-${index}`}>{part}</React.Fragment>;
  });

export const AssistantWidget: React.FC = () => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([
    {
      role: 'assistant',
      content:
        'Hello! I am the **HSMLE Metrology Assistant**. How can I assist you with equipment selection, hardness testing standards (ASTM E384/E18), salt spray corrosion chambers, or specimen preparation lines today?',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userText = input.trim();
    const newMessages = [...messages, { role: 'user', content: userText }];
    setMessages(newMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await api.sendAssistantMessage(newMessages);
      setMessages([...newMessages, { role: 'assistant', content: res.reply }]);
    } catch {
      setMessages([
        ...newMessages,
        {
          role: 'assistant',
          content:
            'Our technical assistant is momentarily reconnecting. You can contact our sales engineering team directly at **+91 7065367774** or submit an RFQ quote request.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = [
    'Recommend a Salt Spray Chamber for ASTM B117',
    'Micro Vickers vs Rockwell Hardness Tester',
    'Abrasive Cutting Machine for alloy steel specimens',
  ];

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
      {/* Floating Toggle Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex items-center space-x-2.5 bg-[#171717] hover:bg-[#262626] text-white pl-4 pr-5 py-3 rounded-full shadow-2xl border border-[#E1C755]/30 transition-all transform hover:scale-105 group"
          title="Ask HSMLE AI Metrology Assistant"
          aria-label="Open Metrology Assistant"
        >
          <span className="w-2 h-2 rounded-full bg-[#E1C755] animate-pulse"></span>
          <Sparkles className="w-4 h-4 text-[#E1C755]" />
          <span className="text-xs font-bold tracking-wide">Metrology Assistant</span>
        </button>
      )}

      {/* Assistant Chat Panel */}
      {isOpen && (
        <div
          className="bg-white rounded-2xl shadow-2xl border border-[#E5E5E5] w-[calc(100vw-2rem)] sm:w-[420px] max-w-[420px] h-[480px] sm:h-[520px] flex flex-col overflow-hidden animate-fadeIn"
          role="dialog"
          aria-label="HSMLE Metrology Assistant"
        >
          {/* Header */}
          <div className="bg-[#171717] text-white p-3.5 flex justify-between items-center border-b border-[#262626] border-t-2 border-t-[#E1C755]">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-full bg-white/10 border border-[#E1C755]/40 flex items-center justify-center text-[#E1C755]">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs tracking-wide flex items-center gap-1.5">
                  <span>HSMLE Technical Assistant</span>
                </h4>
                <p className="text-[10px] text-[#A3A3A3] flex items-center">
                  <span className="w-1.5 h-1.5 bg-[#E1C755] rounded-full inline-block mr-1"></span>
                  Grounded in Verified Catalogue
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-white/70 hover:text-white p-1 rounded-md hover:bg-white/10 transition-colors"
              title="Close chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages Container */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F5F4F0] text-xs">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex space-x-2 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {m.role === 'assistant' && (
                  <div className="w-6 h-6 rounded-full bg-[#171717] text-[#E1C755] flex items-center justify-center shrink-0 mt-0.5 border border-[#E1C755]/30">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-xl p-3 whitespace-pre-wrap leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#171717] text-white rounded-br-none shadow-xs'
                      : 'bg-white text-[#171717] border border-[#E5E5E5] shadow-2xs rounded-bl-none'
                  }`}
                >
                  {m.role === 'assistant' ? renderAssistantContent(m.content) : m.content}
                </div>
                {m.role === 'user' && (
                  <div className="w-6 h-6 rounded-full bg-[#525252] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex items-center space-x-2 text-[#525252] italic text-[11px] p-2 bg-white rounded-lg border border-[#E5E5E5] max-w-[80%]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#171717]" />
                <span>Consulting HSMLE specifications database...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompts */}
          {messages.length <= 2 && (
            <div className="px-3 py-2 bg-white border-t border-[#E5E5E5] flex flex-wrap gap-1.5">
              {quickPrompts.map((q, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setInput(q)}
                  className="text-[10px] bg-[#F5F4F0] border border-[#E5E5E5] text-[#171717] hover:border-[#E1C755] hover:bg-[#F5F4F0] px-2 py-1 rounded-md transition-colors text-left truncate max-w-full font-medium"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <form onSubmit={handleSend} className="p-2.5 bg-white border-t border-[#E5E5E5] flex space-x-2">
            <input
              type="text"
              placeholder="Ask about test loads, ASTM standards, or machines..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 text-xs px-3 py-2 border border-[#E5E5E5] rounded-lg focus:outline-hidden focus:border-[#E1C755] focus:ring-1 focus:ring-[#E1C755] bg-[#F5F4F0]/60 text-[#171717]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="btn-gold btn-sm px-3 py-2 disabled:opacity-50"
              title="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
