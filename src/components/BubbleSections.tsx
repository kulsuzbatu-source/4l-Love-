import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Trash2, Upload } from 'lucide-react';
import type { DjState, MemoryItem, UserProfile } from '../types/app';
import { compressAvatarFile, compressMemoryFile } from '../utils/imageCompressor';
import { isValidPin } from '../utils/roomLogic';
import { parseVideoUrl } from '../utils/videoParser';
import { AvatarImage } from './AvatarImage';

/* ========================================================= */
/* 1. PROFİL DÜZENLEME                                       */
/* ========================================================= */
interface ProfileSectionProps {
  users: UserProfile[];
  onSave: (updated: UserProfile[]) => void;
}

export function ProfileSection({ users, onSave }: ProfileSectionProps) {
  const [drafts, setDrafts] = useState<UserProfile[]>(users);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    setDrafts(users);
  }, [users]);

  const updateField = (idx: number, field: 'name' | 'status', value: string) => {
    setDrafts((prev) => prev.map((u, i) => (i === idx ? { ...u, [field]: value } : u)));
  };

  const handleAvatarSelected = async (idx: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setUploadingIdx(idx);
    try {
      const compressedBase64 = await compressAvatarFile(file, 300);
      const nextUsers = drafts.map((u, i) => (i === idx ? { ...u, avatar: compressedBase64 } : u));
      setDrafts(nextUsers);
      onSave(nextUsers);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Fotoğraf sıkıştırılamadı.');
    } finally {
      setUploadingIdx(null);
    }
  };

  return (
    <section aria-label="Profil Düzenleme" className="h-full overflow-y-auto p-4 lg:p-6 no-scrollbar">
      <div className="max-w-3xl mx-auto space-y-4 pb-8">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-white">4 Kişilik Profil Düzenleme</h2>
          <button
            type="button"
            onClick={() => onSave(drafts)}
            className="min-h-[40px] px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white transition shrink-0"
          >
            Kaydet
          </button>
        </div>

        {uploadError && (
          <p role="alert" className="text-xs text-rose-400 bg-rose-950/50 border border-rose-500/30 rounded-xl px-3 py-2">
            {uploadError}
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {drafts.map((u, idx) => (
            <div key={u.id} className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center gap-3">
                <AvatarImage src={u.avatar} name={u.name} borderColor={u.color} sizeClass="w-12 h-12" />
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-bold text-rose-400">{u.role}</div>
                  <label htmlFor={`edit-name-${idx}`} className="sr-only">
                    {u.role} adı
                  </label>
                  <input
                    id={`edit-name-${idx}`}
                    type="text"
                    value={u.name}
                    onChange={(e) => updateField(idx, 'name', e.target.value)}
                    className="w-full mt-1 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor={`edit-status-${idx}`} className="sr-only">
                  {u.role} durumu
                </label>
                <input
                  id={`edit-status-${idx}`}
                  type="text"
                  value={u.status}
                  onChange={(e) => updateField(idx, 'status', e.target.value)}
                  placeholder="Durum mesajı..."
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <input
                  ref={(el) => {
                    fileInputsRef.current[idx] = el;
                  }}
                  id={`edit-avatar-file-${idx}`}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleAvatarSelected(idx, e)}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={uploadingIdx === idx}
                  onClick={() => fileInputsRef.current[idx]?.click()}
                  className="w-full min-h-[40px] rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 px-3 py-2 text-xs font-semibold text-slate-100 flex items-center justify-center gap-2 transition disabled:opacity-60"
                >
                  <ImagePlus className="w-4 h-4 text-rose-400" aria-hidden="true" />
                  <span>
                    {uploadingIdx === idx ? '300x300 Sıkıştırılıyor...' : 'Galeriden Fotoğraf Seç'}
                  </span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ========================================================= */
/* 2. ANILAR DUVARI                                          */
/* ========================================================= */
interface MemoriesSectionProps {
  memories: MemoryItem[];
  onAdd: (imgUrl: string, caption: string) => void;
  onRemove: (id: string) => void;
}

export function MemoriesSection({ memories, onAdd, onRemove }: MemoriesSectionProps) {
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleGallerySelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setUploading(true);
    try {
      const compressedBase64 = await compressMemoryFile(file, 800);
      onAdd(compressedBase64, caption);
      setCaption('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fotoğraf yüklenemedi.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <section aria-label="Dörtlü Anı Duvarı" className="h-full overflow-y-auto p-4 lg:p-6 no-scrollbar">
      <div className="max-w-3xl mx-auto space-y-4 pb-8">
        <h2 className="text-base font-extrabold text-white">Dörtlü Anı Duvarı</h2>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
          <label htmlFor="memory-caption" className="sr-only">
            Anı notu
          </label>
          <input
            id="memory-caption"
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Önce istersen bu anıya bir not veya tarih yaz..."
            className="w-full min-h-[42px] bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
          />

          <input
            ref={fileInputRef}
            id="memory-file-input"
            type="file"
            accept="image/*"
            onChange={handleGallerySelect}
            className="sr-only"
          />

          {error && <p role="alert" className="text-[11px] text-rose-400">{error}</p>}

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-xs font-bold text-white flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>{uploading ? '800px Optimize Ediliyor...' : 'Galeriden Fotoğraf Seç'}</span>
          </button>

          <p className="text-[11px] text-slate-400 text-center">
            Fotoğraf 800px genişliğe otomatik sıkıştırılır ve anında anı duvarına kaydedilir.
          </p>
        </div>

        {memories.length === 0 ? (
          <div className="text-center py-10 text-xs text-slate-400 bg-white/5 rounded-2xl border border-dashed border-white/10">
            Henüz anı eklenmedi. İlk fotoğrafı yukarıdan galerinden seç!
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {memories.map((m) => (
              <div key={m.id} className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden relative group">
                <img
                  src={m.img}
                  alt={m.caption}
                  referrerPolicy="no-referrer"
                  className="w-full h-32 object-cover bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => onRemove(m.id)}
                  aria-label={`${m.caption} anısını sil`}
                  className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 text-slate-200 hover:text-rose-400 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <p className="p-2.5 text-[11px] text-slate-200 truncate">{m.caption}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* ========================================================= */
/* 3. ORTAK DJ & MÜZİK                                       */
/* ========================================================= */
interface DjSectionProps {
  dj: DjState;
  onUpdateDj: (active: boolean, title: string, url: string) => void;
}

export function DjSection({ dj, onUpdateDj }: DjSectionProps) {
  const [title, setTitle] = useState(dj.title);
  const [url, setUrl] = useState(dj.url);
  const [error, setError] = useState<string | null>(null);

  const parsed = dj.active ? parseVideoUrl(dj.url) : null;

  const handlePlay = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim() || !parseVideoUrl(url)) {
      setError('Lütfen geçerli bir YouTube veya müzik bağlantısı girin.');
      return;
    }
    setError(null);
    onUpdateDj(true, title || 'Ortak Şarkı', url);
  };

  return (
    <section aria-label="Ortak DJ ve Müzik" className="h-full overflow-y-auto p-4 lg:p-6 no-scrollbar">
      <div className="max-w-2xl mx-auto space-y-4 pb-8">
        <div>
          <h2 className="text-base font-extrabold text-white">Ortak DJ & Arka Plan Müziği</h2>
          <p className="text-xs text-slate-400 mt-1">
            Buradan açtığın şarkı dördünüzün telefonunda aynı anda arka planda çalar.
          </p>
        </div>

        <form onSubmit={handlePlay} className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2.5">
          <label htmlFor="dj-song-title" className="sr-only">
            Şarkı adı
          </label>
          <input
            id="dj-song-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Şarkı adı (Örn: Wegh - Rumi)"
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
          />

          <label htmlFor="dj-song-url" className="sr-only">
            YouTube şarkı linki
          </label>
          <input
            id="dj-song-url"
            type="text"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
            placeholder="YouTube şarkı linki yapıştır..."
            className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
          />

          {error && <p role="alert" className="text-[11px] text-rose-400">{error}</p>}

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white transition"
            >
              4 Kişide Çal
            </button>
            <button
              type="button"
              onClick={() => onUpdateDj(false, '', '')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 transition"
            >
              Durdur
            </button>
          </div>
        </form>

        {dj.active && parsed && (
          <div className="rounded-2xl overflow-hidden border border-white/10 bg-black">
            {parsed.type === 'video' ? (
              <video src={parsed.src} controls autoPlay className="w-full h-48 object-contain" />
            ) : (
              <iframe
                title={`DJ Oynatıcı: ${dj.title}`}
                src={parsed.src}
                className="w-full h-48 border-0"
                allow="autoplay"
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/* ========================================================= */
/* 4. ODA PIN AYARLARI                                       */
/* ========================================================= */
interface SettingsSectionProps {
  currentPin: string;
  onUpdatePin: (newPin: string) => Promise<boolean>;
}

export function SettingsSection({ currentPin, onUpdatePin }: SettingsSectionProps) {
  const [newPin, setNewPin] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidPin(newPin)) {
      setStatus({ ok: false, msg: '4 rakamlı bir şifre gir kanka!' });
      return;
    }
    const ok = await onUpdatePin(newPin);
    if (ok) {
      setStatus({ ok: true, msg: `Oda şifresi güncellendi: ${newPin}` });
      setNewPin('');
    }
  };

  return (
    <section aria-label="Oda PIN Ayarları" className="h-full overflow-y-auto p-4 lg:p-6 no-scrollbar">
      <div className="max-w-md mx-auto space-y-4 pb-8">
        <h2 className="text-base font-extrabold text-white">Gizli Oda & PIN Ayarları</h2>

        <form onSubmit={handleSubmit} className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3">
          <div className="text-xs text-slate-400">
            Mevcut Oda Şifresi:{' '}
            <span className="font-mono font-bold text-white tabular-nums">{currentPin}</span>
          </div>

          <div>
            <label htmlFor="new-pin-input" className="block text-xs text-slate-300 font-semibold mb-1.5">
              Yeni 4 Haneli Oda Şifresi
            </label>
            <input
              id="new-pin-input"
              type="text"
              maxLength={4}
              inputMode="numeric"
              value={newPin}
              onChange={(e) => {
                setNewPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 4));
                if (status) setStatus(null);
              }}
              placeholder="Örn: 1453"
              className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-rose-500"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white transition"
          >
            Şifreyi Güncelle
          </button>

          {status && (
            <p
              role="status"
              className={`text-xs font-medium ${status.ok ? 'text-emerald-400' : 'text-rose-400'}`}
            >
              {status.msg}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
