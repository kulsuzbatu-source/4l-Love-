import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import type { GroupMessage, ProfileId, UserProfile } from '../types/app';
import { AvatarImage } from './AvatarImage';

interface ChatTabProps {
  users: UserProfile[];
  currentUserId: ProfileId | null;
  messages: GroupMessage[];
  onSend: (text: string) => void;
  onRequireIdentity: () => void;
}

export function ChatTab({
  users,
  currentUserId,
  messages,
  onSend,
  onRequireIdentity,
}: ChatTabProps) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!currentUserId) {
      onRequireIdentity();
      return;
    }
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };

  return (
    <section aria-label="Dörtlü Grup Sohbeti" className="h-full flex flex-col max-w-4xl mx-auto">
      <div
        ref={listRef}
        data-testid="group-chat-list"
        className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-3 no-scrollbar"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 gap-2">
            <MessageCircle className="w-8 h-8 opacity-40" aria-hidden="true" />
            <p className="text-xs">Henüz mesaj yok. İlk mesajı sen yaz!</p>
          </div>
        ) : (
          messages.map((m) => {
            const sender = users.find((u) => u.id === m.senderId) || users[0];
            const isMe = m.senderId === currentUserId;
            return (
              <div
                key={m.id}
                className={`flex items-end gap-2.5 ${isMe ? 'flex-row-reverse' : ''}`}
              >
                <AvatarImage
                  src={sender.avatar}
                  name={sender.name}
                  borderColor={sender.color}
                  sizeClass="w-8 h-8"
                />
                <div
                  className={`max-w-[76%] rounded-2xl px-3.5 py-2.5 ${
                    isMe
                      ? 'bg-rose-600 text-white rounded-br-sm'
                      : 'bg-white/10 text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {!isMe && (
                    <div className="text-[11px] font-bold mb-0.5" style={{ color: sender.color }}>
                      {sender.name}
                    </div>
                  )}
                  <p className="text-xs break-words leading-relaxed">{m.text}</p>
                  <div className="text-[10px] opacity-65 text-right mt-1 font-mono tabular-nums">
                    {m.time}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="shrink-0 p-3 lg:px-6 bg-[#0c0c13] border-t border-white/8 flex items-center gap-2"
      >
        <label htmlFor="group-chat-input" className="sr-only">
          Grup mesajı
        </label>
        <input
          id="group-chat-input"
          type="text"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Dörtlü gruba yaz..."
          className="flex-1 min-h-[44px] bg-white/5 border border-white/10 rounded-full px-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
        />
        <button
          type="submit"
          aria-label="Mesaj gönder"
          className="w-11 h-11 rounded-full bg-rose-600 hover:bg-rose-500 flex items-center justify-center text-white shrink-0 active:scale-95 transition"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
