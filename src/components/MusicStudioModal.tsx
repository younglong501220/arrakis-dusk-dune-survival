import React, { useRef, useState } from 'react';
import { Download, Image as ImageIcon, Loader2, Music, Play, Square, Upload, X } from 'lucide-react';
import { AiMusicScore, renderScoreToWavUrl } from '../game/musicSynth';

export interface GeneratedTrack {
  title: string;
  mood: string;
  bpm: number;
  audioUrl: string;
  score: AiMusicScore;
}

interface MusicStudioModalProps {
  activeBgmUrl: string | null;
  bgmPlaying: boolean;
  currentTrack: GeneratedTrack | null;
  onTrackGenerated: (track: GeneratedTrack) => void;
  onToggleBgm: () => void;
  onClose: () => void;
}

const PRESET_PROMPTS = [
  {
    label: '厄拉科斯沙漠史詩',
    prompt: 'Epic desert sci-fi soundtrack with deep brass drones, hypnotic oud pulse, and thunderous sandstorm war drums',
  },
  {
    label: '離子風暴電子脈衝',
    prompt: 'Tense cyberpunk ion storm electronic pulse, driving synth bass, and shimmering arpeggiated alarms',
  },
  {
    label: '勝利凱旋短曲',
    prompt: 'Heroic triumphant sci-fi victory jingle with bright brass fanfare and uplifting percussion',
  },
];

export const MusicStudioModal: React.FC<MusicStudioModalProps> = ({
  activeBgmUrl,
  bgmPlaying,
  currentTrack,
  onTrackGenerated,
  onToggleBgm,
  onClose,
}) => {
  const [prompt, setPrompt] = useState(PRESET_PROMPTS[0].prompt);
  const [style, setStyle] = useState<'soundtrack' | 'jingle' | 'ambient'>('soundtrack');
  const [durationSeconds, setDurationSeconds] = useState<number>(16);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('圖片檔案過大，請選擇 4MB 以下的圖片。');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx > -1) {
        setImagePreview(result);
        setImageBase64(result.slice(commaIdx + 1));
        setImageMimeType(file.type || 'image/jpeg');
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() && !imageBase64) {
      setError('請輸入音樂描述或上傳靈感圖片。');
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/music/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageBase64 ? imageMimeType : undefined,
          style,
          durationSeconds,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          res.status === 404 || res.status === 405
            ? '目前為靜態頁面環境，AI 配樂伺服器 API 無法於 GitHub Pages 直接呼叫，遊戲主體可正常遊玩。'
            : `伺服器回應格式異常 (${res.status})`,
        );
      }

      const data = (await res.json()) as {
        score?: AiMusicScore;
        durationSeconds?: number;
        error?: string;
      };

      if (!res.ok || !data.score) {
        throw new Error(data.error || `伺服器回應錯誤 (${res.status})`);
      }

      const { audioUrl } = await renderScoreToWavUrl(data.score, data.durationSeconds ?? durationSeconds);
      onTrackGenerated({
        title: data.score.title || 'Arrakis Custom Track',
        mood: data.score.mood || 'Desert Sci-Fi',
        bpm: data.score.bpm || 110,
        audioUrl,
        score: data.score,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '生成音樂失敗，請稍後再試。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090604]/88 p-4 sm:p-6 overflow-y-auto">
      <div className="chamfer-modal w-full max-w-[620px] border-2 border-[#d4a64a] bg-[#140e09] p-6 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <div className="text-xs font-semibold text-[#2ee6ff] mb-1">
              AI 配樂編曲室
            </div>
            <h2 className="font-display text-2xl font-bold text-[#fff2d6]">
              生成專屬遊戲配樂與音效短曲
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 border border-[#7d5f26] bg-[#1e150e] text-[#d4a64a] hover:border-[#ff9d3b] hover:text-white cursor-pointer"
            aria-label="關閉音樂工作室"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="music-prompt" className="text-xs font-medium text-[#d4a64a]">
                音樂風格描述 / Prompt
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_PROMPTS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setPrompt(preset.prompt)}
                    className="px-2 py-0.5 text-[11px] border border-[#7d5f26]/70 bg-[#1e150e] text-[#e6d5b8] hover:border-[#ff9d3b] cursor-pointer whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              id="music-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="輸入想要的節奏、樂器、氛圍（例如：沙暴中的低沉銅管與部落戰鼓）"
              className="w-full border border-[#7d5f26] bg-black/50 px-3 py-2 text-sm text-[#f4ead5] placeholder-[#7d6c53] focus:outline-none focus:border-[#2ee6ff]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-medium text-[#d4a64a] mb-1.5">
                曲目類型與長度
              </span>
              <div className="flex gap-1.5">
                {(['soundtrack', 'jingle', 'ambient'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setStyle(item)}
                    className={`flex-1 py-1.5 text-xs font-medium border cursor-pointer whitespace-nowrap ${
                      style === item
                        ? 'border-[#2ee6ff] bg-[#102d36] text-[#2ee6ff]'
                        : 'border-[#7d5f26]/70 bg-[#1e150e] text-[#b8a382]'
                    }`}
                  >
                    {item === 'soundtrack' ? '配樂' : item === 'jingle' ? '短曲' : '氛圍'}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5 mt-2">
                {[12, 16, 24].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDurationSeconds(sec)}
                    className={`flex-1 py-1 text-xs font-telemetry border cursor-pointer ${
                      durationSeconds === sec
                        ? 'border-[#ff9d3b] bg-[#362010] text-[#ff9d3b]'
                        : 'border-[#7d5f26]/60 bg-[#1a120b] text-[#b8a382]'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#d4a64a] mb-1.5">
                靈感圖片（選填）
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageSelect}
                className="hidden"
              />
              {imagePreview ? (
                <div className="flex items-center gap-2.5 border border-[#7d5f26] bg-black/40 p-2">
                  <img
                    src={imagePreview}
                    alt="音樂靈感圖片預覽"
                    className="w-12 h-12 object-cover border border-[#7d5f26]/60"
                  />
                  <div className="flex-1 min-w-0 text-xs text-[#b8a382] truncate">
                    已載入視覺參考圖片
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setImagePreview(null);
                      setImageBase64('');
                    }}
                    className="p-1 text-[#b8a382] hover:text-white cursor-pointer"
                    aria-label="移除圖片"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-[64px] flex items-center justify-center gap-2 border border-dashed border-[#7d5f26] bg-black/30 text-xs text-[#b8a382] hover:border-[#2ee6ff] hover:text-[#2ee6ff] cursor-pointer"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <ImageIcon className="w-4 h-4" aria-hidden="true" />
                  <span>上傳圖片生成配樂</span>
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="border border-[#ff4f4f]/70 bg-[#3a1212] px-3.5 py-2 text-xs text-[#ffd2d2]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3 text-sm font-bold text-[#160a02] border border-[#ffd28a] cursor-pointer disabled:opacity-60 disabled:cursor-wait"
            style={{ background: 'linear-gradient(90deg, #d85712, #ff8f2b)' }}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>AI 編曲與音訊合成中...</span>
              </>
            ) : (
              <>
                <Music className="w-4 h-4" aria-hidden="true" />
                <span>生成專屬配樂</span>
              </>
            )}
          </button>
        </form>

        {currentTrack && (
          <div className="mt-5 border border-[#2ee6ff]/50 bg-[#0b1b21] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div>
                <div className="text-sm font-bold text-[#f4ead5]">{currentTrack.title}</div>
                <div className="text-xs text-[#9ecdd6]">
                  {currentTrack.mood} · <span className="font-telemetry">{currentTrack.bpm} BPM</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleBgm}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#2ee6ff] bg-[#12303a] text-[#2ee6ff] hover:bg-[#194250] cursor-pointer whitespace-nowrap"
                >
                  {bgmPlaying && activeBgmUrl === currentTrack.audioUrl ? (
                    <>
                      <Square className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>停止背景配樂</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>設為遊戲背景配樂</span>
                    </>
                  )}
                </button>
                <a
                  href={currentTrack.audioUrl}
                  download={`${currentTrack.title.replace(/\s+/g, '_').toLowerCase()}.wav`}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#7d5f26] bg-[#1b140d] text-[#d4a64a] hover:border-[#ff9d3b] hover:text-white whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>WAV</span>
                </a>
              </div>
            </div>
            <audio
              key={currentTrack.audioUrl}
              controls
              loop
              src={currentTrack.audioUrl}
              className="w-full h-9"
            />
          </div>
        )}
      </div>
    </div>
  );
};
