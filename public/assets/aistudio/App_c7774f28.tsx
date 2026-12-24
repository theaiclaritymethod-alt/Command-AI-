
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { geminiService } from './services/geminiService';
import { 
  GenerationStatus, 
  GeneratedMedia, 
  GenerationStep, 
  Scene, 
  Transition, 
  AppTab, 
  ChatMessage,
  ImageSize,
  AspectRatio,
  NarrationStyle,
  ExportSettings,
  VisualStyle
} from './types';
import { encode, decode, decodeAudioData } from './utils/audioUtils';
import { mixVideoAndAudio } from './utils/videoMixer';

const Header: React.FC<{ activeTab: AppTab; setTab: (t: AppTab) => void }> = ({ activeTab, setTab }) => (
  <header className="py-4 px-8 flex justify-between items-center border-b border-white/5 bg-black/40 backdrop-blur-md sticky top-0 z-50">
    <div className="flex items-center gap-6">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 gradient-bg rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/20">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.934a.5.5 0 0 0-.777-.416L16 11"/><rect width="12" height="10" x="2" y="7" rx="2"/></svg>
        </div>
        <h1 className="text-xl font-bold tracking-tight">VeloGen <span className="text-indigo-400">AI</span></h1>
      </div>
      <nav className="hidden md:flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/5">
        {(['studio', 'imagelab', 'assistant', 'live'] as AppTab[]).map(tab => (
          <button
            key={tab}
            onClick={() => setTab(tab)}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${activeTab === tab ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20' : 'text-gray-500 hover:text-white'}`}
          >
            {tab}
          </button>
        ))}
      </nav>
    </div>
    <div className="flex items-center gap-4">
      <button onClick={() => (window as any).aistudio.openSelectKey()} className="px-4 py-2 text-xs font-bold uppercase tracking-widest rounded-full bg-white/5 hover:bg-white/10 border border-white/10 transition-all text-gray-400 hover:text-white">API Key</button>
    </div>
  </header>
);

const StyleTile: React.FC<{ name: VisualStyle; active: boolean; onClick: () => void }> = ({ name, active, onClick }) => {
  const getIcon = (s: VisualStyle) => {
    switch (s) {
      case 'Cartoon': return '🎨';
      case 'Caricature': return '✍️';
      case 'Photo-realistic': return '📸';
      case 'Cyberpunk': return '🌌';
      case 'Anime': return '🎥';
      case 'Doodle': return '🖊️';
      case 'Abstract': return '🖼️';
      case 'Cinematic': return '🎬';
      default: return '✨';
    }
  };

  return (
    <button 
      onClick={onClick}
      className={`px-3 py-3 rounded-2xl border flex flex-col items-center gap-2 transition-all flex-1 min-w-[80px] group ${active ? 'border-indigo-500 bg-indigo-500/20 text-white shadow-[0_0_20px_rgba(99,102,241,0.2)]' : 'bg-white/5 border-white/10 text-gray-500 hover:bg-white/10 hover:border-white/20'}`}
    >
      <span className={`text-2xl transition-transform duration-300 ${active ? 'scale-110' : 'group-hover:scale-110'}`}>{getIcon(name)}</span>
      <span className="text-[9px] font-black uppercase tracking-widest text-center leading-tight">{name}</span>
    </button>
  );
};

export default function App() {
  const [tab, setTab] = useState<AppTab>('studio');
  const [viewMode, setViewMode] = useState<'storyboard' | 'technical' | 'json'>('storyboard');
  const [scenes, setScenes] = useState<Scene[]>([
    { id: '1', title: 'Arrival', prompt: 'Cinematic wide shot of a neon cyberpunk city street in heavy rain.', summary: 'Character arrives at a rain-slicked futuristic boulevard.', narrationPrompt: 'Night city is a concrete jungle of light and shadow.', voiceName: 'Kore', narrationStyle: 'Dramatic', duration: 7, transition: { type: 'crossfade', duration: 1.5 }, isSplitCorrect: true }
  ]);
  const [status, setStatus] = useState<GenerationStatus>(GenerationStatus.IDLE);
  const [steps, setSteps] = useState<GenerationStep[]>([]);
  const [media, setMedia] = useState<GeneratedMedia>({});
  const [error, setError] = useState<string | null>(null);

  // Styling State
  const [selectedStyles, setSelectedStyles] = useState<VisualStyle[]>(['Cinematic']);
  const [isStylizing, setIsStylizing] = useState(false);

  // Script Import State
  const [showScriptModal, setShowScriptModal] = useState(false);
  const [scriptInput, setScriptInput] = useState('');
  const [importTab, setImportTab] = useState<'json' | 'ai'>('ai');
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Export Settings
  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    resolution: '720p',
    format: 'video/webm',
    bitrate: 8 
  });

  const totalDuration = useMemo(() => scenes.reduce((acc, s) => acc + s.duration, 0), [scenes]);
  const [bgMusic, setBgMusic] = useState<string>('https://assets.mixkit.co/music/preview/mixkit-tech-house-vibes-130.mp3');
  const [bgMusicVolume, setBgMusicVolume] = useState<number>(0.3);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);

  const [labPrompt, setLabPrompt] = useState('');
  const [imgSize, setImgSize] = useState<ImageSize>('1K');
  const [imgRatio, setImgRatio] = useState<AspectRatio>('16:9');
  const [labResult, setLabResult] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [thinkingMode, setThinkingMode] = useState(false);
  const [analyzingFile, setAnalyzingFile] = useState<File | null>(null);
  const [analyzingPreview, setAnalyzingPreview] = useState<string | null>(null);

  const [liveTranscript, setLiveTranscript] = useState<string[]>([]);
  const [isLiveActive, setIsLiveActive] = useState(false);
  const liveSessionRef = useRef<any>(null);
  const audioContextInRef = useRef<AudioContext | null>(null);
  const audioContextOutRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);

  useEffect(() => {
    if (audioPreviewRef.current) {
      audioPreviewRef.current.volume = bgMusicVolume;
    }
  }, [bgMusicVolume]);

  const toggleStyle = (style: VisualStyle) => {
    if (selectedStyles.includes(style)) {
      if (selectedStyles.length > 1) setSelectedStyles(selectedStyles.filter(s => s !== style));
    } else {
      setSelectedStyles([...selectedStyles, style]);
    }
  };

  const addScene = () => {
    const newId = Date.now().toString();
    const updated = scenes.map((s, idx) => idx === scenes.length - 1 ? { ...s, transition: { type: 'crossfade' as const, duration: 1.0 } } : s);
    setScenes([...updated, { id: newId, title: `Scene ${scenes.length + 1}`, prompt: '', duration: 7, voiceName: 'Kore', narrationStyle: 'Neutral' }]);
  };

  const updateScene = (id: string, updates: Partial<Scene>) => setScenes(scenes.map(s => s.id === id ? { ...s, ...updates } : s));

  const handleSceneImageUpload = (id: string, file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => updateScene(id, { imageBase64: e.target?.result as string });
    reader.readAsDataURL(file);
  };

  const stylizeProduction = async () => {
    setIsStylizing(true);
    try {
      const primaryStyle = selectedStyles[0];
      const scenesData = scenes.map((s, idx) => ({
        SceneNumber: idx + 1,
        Setting: s.prompt.split('.')[0] || s.title || "Scene",
        Characters: [],
        Cues: [s.prompt]
      }));
      const stylizedData = await geminiService.renderSceneVisuals(scenesData, primaryStyle);
      const updatedScenes = scenes.map((s, idx) => {
        const styleInfo = stylizedData.find(d => d.SceneNumber === idx + 1);
        return styleInfo ? { ...s, visualDescription: styleInfo.VisualDescription, styleApplied: primaryStyle } : s;
      });
      setScenes(updatedScenes);
    } catch (e: any) { setError("Stylization failed."); }
    finally { setIsStylizing(false); }
  };

  const handleImport = async () => {
    if (importTab === 'json') {
      try { applyImportedData(JSON.parse(scriptInput)); } catch (e) { setError("Invalid JSON."); }
    } else {
      setIsAnalyzing(true);
      try { 
        const analysis = await geminiService.analyzeScript(scriptInput);
        applyImportedData(analysis); 
      } 
      catch (e: any) { setError(e.message); }
      finally { setIsAnalyzing(false); }
    }
  };

  const applyImportedData = (data: any) => {
    // Standardize to array format
    const scenesToProcess = Array.isArray(data) ? data : (typeof data === 'object' ? Object.values(data) : []);
    
    if (scenesToProcess.length === 0) {
      setError("No scenes found in the input data.");
      return;
    }

    const importedScenes: Scene[] = scenesToProcess.map((val: any, idx) => {
      let duration = 5;
      if (val.Duration) {
        const parts = val.Duration.split('–');
        if (parts.length === 2) {
          const parseTime = (t: string) => {
            const [m, s] = t.trim().split(':').map(Number);
            return (m || 0) * 60 + (s || 0);
          };
          duration = Math.max(3, parseTime(parts[1]) - parseTime(parts[0]));
        } else {
          duration = parseInt(val.Duration) || 5;
        }
      }
      const prompt = `Location: ${val.Setting || 'Unknown'}. Characters: ${val.Characters?.join(', ') || 'None'}. Actions: ${val.Cues?.join(', ') || 'None'}.`;
      const narration = val.Dialogue?.length > 0 ? val.Dialogue.join(' ') : (val.Cues?.join('. ') || '');
      return {
        id: `script-${idx}-${Date.now()}`,
        title: val.Title || `Scene ${idx + 1}`,
        prompt,
        summary: val.StoryboardSummary,
        narrationPrompt: narration,
        duration,
        narrationStyle: 'Professional',
        voiceName: 'Kore',
        transition: { type: 'crossfade', duration: 1.0 },
        isSplitCorrect: true
      };
    });
    
    setScenes(importedScenes);
    setShowScriptModal(false);
    setScriptInput('');
  };

  const togglePreview = () => {
    if (isPreviewing) {
      if (audioPreviewRef.current) { audioPreviewRef.current.pause(); audioPreviewRef.current = null; }
      setIsPreviewing(false); return;
    }
    const audio = new Audio(bgMusic);
    audio.volume = bgMusicVolume; audioPreviewRef.current = audio; setIsPreviewing(true);
    audio.play().catch(() => setIsPreviewing(false));
    setTimeout(() => { if (audioPreviewRef.current === audio) { audio.pause(); setIsPreviewing(false); } }, 5000);
  };

  const generateFullVideo = async () => {
    setError(null); setMedia({}); setSteps([]); setStatus(GenerationStatus.GENERATING_IMAGE);
    try {
      const hasKey = await (window as any).aistudio.hasSelectedApiKey();
      if (!hasKey) await (window as any).aistudio.openSelectKey();
      
      const updatedScenes = [...scenes];
      if (!updatedScenes[0].imageBase64) {
        setSteps([{ status: GenerationStatus.GENERATING_IMAGE, message: 'Seeding Visual Anchor...' }]);
        updatedScenes[0].imageBase64 = await geminiService.generateImagePro(scenes[0].visualDescription || scenes[0].prompt, '1K', '16:9');
        setScenes(updatedScenes);
      }
      setStatus(GenerationStatus.GENERATING_AUDIO);
      const audioTracks: { url: string; startTime: number }[] = [];
      let currentStartTime = 0;
      for (let i = 0; i < scenes.length; i++) {
        setSteps(p => [...p, { status: GenerationStatus.GENERATING_AUDIO, message: `Narrating: ${scenes[i].title || 'Scene'}...`, sceneIndex: i }]);
        const url = await geminiService.generateSpeech(scenes[i].narrationPrompt || scenes[i].prompt, scenes[i].duration, scenes[i].voiceName, scenes[i].narrationStyle);
        updatedScenes[i] = { ...updatedScenes[i], audioUrl: url };
        audioTracks.push({ url, startTime: currentStartTime });
        currentStartTime += scenes[i].duration;
      }
      setScenes(updatedScenes);
      setStatus(GenerationStatus.GENERATING_VIDEO);
      const vUrl = await geminiService.generateVideo(updatedScenes, scenes.map(s => s.transition).filter((t): t is Transition => !!t), undefined, (idx) => {
        setSteps(p => [...p, { status: GenerationStatus.GENERATING_VIDEO, message: `Rendering: ${scenes[idx].title || 'Scene'}...`, sceneIndex: idx }]);
      });
      setSteps(p => [...p, { status: GenerationStatus.GENERATING_VIDEO, message: 'Final Mastering...' }]);
      const blob = await mixVideoAndAudio(vUrl, audioTracks, bgMusic, bgMusicVolume, exportSettings);
      setMedia({ videoUrl: URL.createObjectURL(blob) }); setStatus(GenerationStatus.SUCCESS);
    } catch (e: any) { setError(e.message); setStatus(GenerationStatus.ERROR); }
  };

  const runImageGen = async () => {
    if (!labPrompt.trim()) return;
    const hasKey = await (window as any).aistudio.hasSelectedApiKey();
    if (!hasKey) await (window as any).aistudio.openSelectKey();
    
    setStatus(GenerationStatus.GENERATING_IMAGE);
    setError(null);
    try {
      const res = await geminiService.generateImagePro(labPrompt, imgSize, imgRatio);
      setLabResult(res);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setStatus(GenerationStatus.IDLE);
    }
  };

  const runImageEdit = async () => {
    if (!labPrompt.trim() || !labResult) {
      if (!labResult) setError("Please generate or provide an image to edit.");
      return;
    }
    const hasKey = await (window as any).aistudio.hasSelectedApiKey();
    if (!hasKey) await (window as any).aistudio.openSelectKey();

    setStatus(GenerationStatus.GENERATING_IMAGE);
    setError(null);
    try {
      const res = await geminiService.editImage(labResult, labPrompt);
      setLabResult(res);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setStatus(GenerationStatus.IDLE);
    }
  };

  const handleChat = async () => {
    if (!chatInput.trim()) return; setChatMessages(p => [...p, { role: 'user', text: chatInput }]);
    const val = chatInput; setChatInput(''); setStatus(GenerationStatus.GENERATING_IMAGE);
    try { 
      const response = await geminiService.askGemini(val, thinkingMode, analyzingFile && analyzingPreview ? { data: analyzingPreview, type: analyzingFile.type } : undefined);
      setChatMessages(p => [...p, { role: 'model', text: response, isThinking: thinkingMode }]); 
    } 
    catch (e: any) { setChatMessages(p => [...p, { role: 'model', text: `Error: ${e.message}` }]); }
    finally { setStatus(GenerationStatus.IDLE); }
  };

  const toggleLive = async () => {
    if (isLiveActive) { liveSessionRef.current?.close(); audioContextInRef.current?.close(); audioContextOutRef.current?.close(); setIsLiveActive(false); return; }
    try {
      const audioCtxIn = new AudioContext({ sampleRate: 16000 });
      const audioCtxOut = new AudioContext({ sampleRate: 24000 });
      audioContextInRef.current = audioCtxIn; audioContextOutRef.current = audioCtxOut;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const session = await geminiService.connectLive({
        onMessage: (msg) => setLiveTranscript(p => [...p, msg]),
        onAudio: async (data) => {
          const buffer = await decodeAudioData(decode(data), audioCtxOut, 24000, 1);
          const source = audioCtxOut.createBufferSource();
          source.buffer = buffer; source.connect(audioCtxOut.destination);
          source.start(Math.max(nextStartTimeRef.current, audioCtxOut.currentTime));
          nextStartTimeRef.current = Math.max(nextStartTimeRef.current, audioCtxOut.currentTime) + buffer.duration;
        }
      });
      liveSessionRef.current = session;
      const src = audioCtxIn.createMediaStreamSource(stream);
      const proc = audioCtxIn.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => {
        const input = e.inputBuffer.getChannelData(0);
        const int16 = new Int16Array(input.length);
        for (let i = 0; i < input.length; i++) int16[i] = input[i] * 32768;
        session.sendRealtimeInput({ media: { data: encode(new Uint8Array(int16.buffer)), mimeType: 'audio/pcm;rate=16000' } });
      };
      src.connect(proc); proc.connect(audioCtxIn.destination); setIsLiveActive(true);
    } catch (e: any) { setError(e.message); setIsLiveActive(false); }
  };

  const downloadStoryboard = () => {
    const text = scenes.map((s, i) => `SCENE ${i+1}: ${s.title || 'Untitled'}\nSUMMARY: ${s.summary || 'N/A'}\nPROMPT: ${s.prompt}\n---`).join('\n\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'storyboard.txt';
    a.click();
  };

  const exportJSON = () => {
    const data = JSON.stringify(scenes, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'production_config.json';
    a.click();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#020617] text-gray-200 selection:bg-indigo-500/30">
      <Header activeTab={tab} setTab={setTab} />

      <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-8 overflow-hidden flex flex-col">
        {tab === 'studio' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 h-full">
            {/* Left Panel: Studio Workflow */}
            <div className="lg:col-span-5 flex flex-col gap-6 overflow-y-auto pr-3 custom-scrollbar pb-20">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-3xl font-black tracking-tighter text-indigo-100 uppercase leading-none">Studio Timeline</h2>
                  <p className="text-gray-500 text-xs mt-2 uppercase tracking-widest font-bold">Project Length: <span className="text-indigo-400">{totalDuration}s</span></p>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => setShowScriptModal(true)} 
                    className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-indigo-500 text-white shadow-xl shadow-indigo-500/20 hover:scale-[1.02] active:scale-95 transition-all"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>
                    <span className="text-[11px] font-black uppercase tracking-widest">Import Video Script</span>
                  </button>
                  <button onClick={addScene} className="p-3 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-gray-400 transition-all" title="Add Scene Manually">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12h14M12 5v14"/></svg>
                  </button>
                </div>
              </div>

              {/* Enhanced Style Selector */}
              <div className="glass p-6 rounded-[2.5rem] border border-white/5 bg-white/[0.02] shadow-inner">
                <label className="text-[10px] font-black uppercase text-indigo-400 mb-4 block tracking-[0.2em]">Atmospheric Styles</label>
                <div className="grid grid-cols-4 gap-2 mb-4">
                  {(['Cartoon', 'Caricature', 'Photo-realistic', 'Cyberpunk', 'Anime', 'Doodle', 'Abstract', 'Cinematic'] as VisualStyle[]).map(s => (
                    <StyleTile key={s} name={s} active={selectedStyles.includes(s)} onClick={() => toggleStyle(s)} />
                  ))}
                </div>
                <button 
                  onClick={stylizeProduction} 
                  disabled={isStylizing}
                  className="w-full py-4 rounded-2xl bg-indigo-500 font-black uppercase text-[10px] tracking-[0.3em] text-white shadow-xl shadow-indigo-500/20 disabled:opacity-50 flex items-center justify-center gap-2 hover:bg-indigo-400 transition-all active:scale-[0.98]"
                >
                  {isStylizing ? 'Rendering Stylized Concepts...' : 'Render Visual Logic'}
                </button>
              </div>

              {/* Display Panels Toggle */}
              <div className="flex bg-white/5 p-1 rounded-2xl border border-white/10 self-start">
                <button onClick={() => setViewMode('storyboard')} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${viewMode === 'storyboard' ? 'bg-indigo-500 text-white shadow-lg' : 'text-gray-500 hover:text-white'}`}>Storyboard</button>
                <button onClick={() => setViewMode('technical')} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${viewMode === 'technical' ? 'bg-indigo-500 text-white shadow-lg' : 'text-gray-500 hover:text-white'}`}>Technical</button>
                <button onClick={() => setViewMode('json')} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${viewMode === 'json' ? 'bg-indigo-500 text-white shadow-lg' : 'text-gray-500 hover:text-white'}`}>JSON Output</button>
              </div>

              {/* Main Content Area */}
              <div className="flex flex-col gap-5">
                {viewMode === 'json' ? (
                  <div className="relative">
                    <div className="glass p-6 rounded-[2.5rem] border border-white/10 bg-black/40 font-mono text-[10px] text-indigo-300/80 overflow-x-auto whitespace-pre max-h-[500px] custom-scrollbar">
                      {JSON.stringify(scenes, null, 2)}
                    </div>
                    <button onClick={exportJSON} className="absolute top-4 right-4 p-3 rounded-xl bg-white/5 hover:bg-white/10 text-indigo-400 border border-white/10 backdrop-blur-md">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between items-center px-2">
                       <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{viewMode === 'storyboard' ? 'Creative Review' : 'Prompt Matrix'}</p>
                       <button onClick={viewMode === 'storyboard' ? downloadStoryboard : undefined} className="text-[9px] font-black text-indigo-400 uppercase tracking-widest hover:text-white transition-colors">
                        {viewMode === 'storyboard' ? 'Download Board' : ''}
                       </button>
                    </div>
                    {scenes.map((scene, idx) => (
                      <div key={scene.id} className="glass p-6 rounded-[3rem] border border-white/5 relative group bg-white/[0.01] hover:bg-white/[0.03] transition-all duration-500">
                        <div className="flex justify-between items-center mb-5">
                          <div className="flex items-center gap-4">
                            <span className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-xs font-black text-indigo-400">{idx+1}</span>
                            <input 
                              value={scene.title || ''} 
                              onChange={e => updateScene(scene.id, { title: e.target.value })} 
                              className="bg-transparent border-none text-base font-black text-white placeholder:text-gray-700 outline-none w-56 focus:text-indigo-300"
                            />
                          </div>
                          <div className="flex items-center gap-4">
                             {/* Feedback Loop Toggle */}
                             <button 
                              onClick={() => updateScene(scene.id, { isSplitCorrect: !scene.isSplitCorrect })}
                              className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-[9px] font-black uppercase tracking-widest transition-all ${scene.isSplitCorrect ? 'border-green-500/40 bg-green-500/10 text-green-400' : 'border-white/5 bg-white/5 text-gray-700'}`}
                              title="Feedback: Was the scene split logically?"
                             >
                              Split {scene.isSplitCorrect ? 'Valid' : 'Invalid'}
                             </button>
                             <button onClick={() => setScenes(scenes.filter(s => s.id !== scene.id))} className="text-gray-700 hover:text-red-400 transition-all opacity-0 group-hover:opacity-100 hover:rotate-90"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg></button>
                          </div>
                        </div>

                        <div className="flex gap-5 items-start">
                          <div className="relative flex-shrink-0">
                            <input type="file" id={`img-${scene.id}`} className="hidden" onChange={e => e.target.files?.[0] && handleSceneImageUpload(scene.id, e.target.files[0])} />
                            <label htmlFor={`img-${scene.id}`} className={`w-28 h-28 rounded-[2rem] border border-dashed flex flex-col items-center justify-center cursor-pointer transition-all overflow-hidden ${scene.imageBase64 ? 'border-indigo-500/50' : 'border-white/10 hover:border-indigo-500/30'}`}>
                              {scene.imageBase64 ? <img src={scene.imageBase64} className="w-full h-full object-cover" /> : <div className="text-center px-2 opacity-10"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mx-auto mb-2"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg><span className="text-[9px] font-black uppercase tracking-widest">Seed Frame</span></div>}
                            </label>
                          </div>

                          <div className="flex-1 flex flex-col gap-3">
                            {viewMode === 'storyboard' ? (
                              <>
                                <div className="p-4 bg-indigo-500/5 border border-indigo-500/10 rounded-2xl">
                                  <p className="text-[9px] font-black text-indigo-400/60 uppercase tracking-widest mb-1.5">Narrative Core</p>
                                  <p className="text-[11px] text-gray-300 italic leading-relaxed">{scene.summary || 'Analyze a script to generate storyboard data.'}</p>
                                </div>
                                {scene.visualDescription && (
                                  <div className="p-4 bg-white/5 border border-white/10 rounded-2xl">
                                    <p className="text-[9px] font-black text-gray-500 uppercase tracking-widest mb-1.5">Render Context — {scene.styleApplied}</p>
                                    <p className="text-[10px] text-indigo-200/50 leading-snug line-clamp-3">{scene.visualDescription}</p>
                                  </div>
                                )}
                              </>
                            ) : (
                              <>
                                <div className="relative">
                                  <label className="absolute -top-2 left-4 px-2 bg-[#0a0f1e] text-[8px] font-black text-indigo-500 uppercase tracking-widest">Visual Logic</label>
                                  <textarea 
                                    value={scene.prompt} 
                                    onChange={e => updateScene(scene.id, { prompt: e.target.value })} 
                                    className="w-full bg-black/40 border border-white/10 rounded-2xl p-4 text-[11px] h-24 outline-none focus:border-indigo-500/50 resize-none font-mono scrollbar-hide"
                                  />
                                </div>
                                <div className="relative">
                                  <label className="absolute -top-2 left-4 px-2 bg-[#0a0f1e] text-[8px] font-black text-indigo-500/50 uppercase tracking-widest">Vocal Script</label>
                                  <textarea 
                                    value={scene.narrationPrompt || ''} 
                                    onChange={e => updateScene(scene.id, { narrationPrompt: e.target.value })} 
                                    className="w-full bg-transparent border border-white/5 rounded-xl p-3 text-[10px] text-indigo-300/60 italic outline-none resize-none h-10 scrollbar-hide"
                                  />
                                </div>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-4 mt-5 pt-5 border-t border-white/5">
                          <div className="flex items-center gap-3 bg-black/40 px-4 py-2 rounded-full border border-white/10">
                            <input type="number" min="3" max="60" value={scene.duration} onChange={e => updateScene(scene.id, { duration: parseInt(e.target.value) || 3 })} className="bg-transparent text-xs w-8 p-0 text-center font-black text-indigo-400 outline-none" />
                            <span className="text-[9px] text-gray-600 font-black uppercase tracking-widest">Seconds</span>
                          </div>
                          <div className="flex items-center gap-2 ml-auto">
                            <span className="text-[8px] font-black text-gray-700 uppercase tracking-widest">Narration:</span>
                            <select value={scene.narrationStyle} onChange={e => updateScene(scene.id, { narrationStyle: e.target.value as any })} className="bg-transparent text-[10px] text-indigo-300/80 font-black uppercase outline-none hover:text-white transition-colors cursor-pointer">
                              {['Neutral', 'Dramatic', 'Cheerful', 'Professional', 'Whispered', 'Energetic', 'Somber'].map(s => <option key={s} value={s} className="bg-slate-900">{s}</option>)}
                            </select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
              <button 
                onClick={generateFullVideo} 
                disabled={status !== GenerationStatus.IDLE && status !== GenerationStatus.SUCCESS && status !== GenerationStatus.ERROR}
                className="w-full py-6 gradient-bg rounded-[3rem] font-black text-white shadow-2xl shadow-indigo-500/40 hover:scale-[1.01] active:scale-[0.98] transition-all disabled:opacity-50 uppercase tracking-[0.4em] text-[11px] mt-4"
              >
                {status === GenerationStatus.IDLE || status === GenerationStatus.SUCCESS || status === GenerationStatus.ERROR ? 'Master Sync Production' : 'Processing Neural Frames...'}
              </button>
            </div>

            {/* Right Panel: Mastering & Monitor */}
            <div className="lg:col-span-7 flex flex-col gap-8 h-full">
              <div className="glass aspect-video rounded-[4rem] overflow-hidden bg-black flex items-center justify-center relative shadow-[0_0_100px_rgba(0,0,0,0.5)] border border-white/10 group">
                {media.videoUrl ? <video src={media.videoUrl} controls autoPlay className="w-full h-full object-cover" /> : <div className="text-gray-700 text-center px-12 group-hover:scale-110 transition-transform duration-1000"><svg className="mx-auto mb-8 opacity-5" width="160" height="160" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 7h10M7 12h10M7 17h10"/></svg><p className="text-2xl font-black opacity-10 tracking-[0.5em] uppercase">Production Monitor</p></div>}
              </div>
              
              <div className="grid grid-cols-2 gap-8">
                {/* Atmos Control */}
                <div className="glass p-8 rounded-[3.5rem] border border-white/5 bg-white/[0.01] shadow-inner">
                   <h3 className="text-[10px] font-black uppercase text-indigo-400 mb-6 tracking-widest flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"/> Audio Master</h3>
                   <div className="flex flex-col gap-6">
                      <select value={bgMusic} onChange={e => { setBgMusic(e.target.value); if (isPreviewing) togglePreview(); }} className="w-full bg-black/40 border border-white/10 rounded-[1.5rem] px-5 py-4 text-xs font-bold outline-none text-gray-300 focus:border-indigo-500/50 transition-all">
                        <option value="https://assets.mixkit.co/music/preview/mixkit-tech-house-vibes-130.mp3">Cyber Tech Atmos</option>
                        <option value="https://assets.mixkit.co/music/preview/mixkit-hip-hop-02-738.mp3">Lo-Fi Urban Beat</option>
                        <option value="https://assets.mixkit.co/music/preview/mixkit-dreaming-big-31.mp3">Cinematic Grandeur</option>
                      </select>
                      <div className="flex flex-col gap-3">
                        <div className="flex justify-between items-center px-1">
                          <label className="text-[9px] font-black text-gray-600 uppercase tracking-widest">Atmos Layer Gain</label>
                          <span className="text-[10px] font-black text-indigo-400">{Math.round(bgMusicVolume * 100)}%</span>
                        </div>
                        <input type="range" min="0" max="1" step="0.05" value={bgMusicVolume} onChange={e => setBgMusicVolume(parseFloat(e.target.value))} className="w-full h-2 bg-white/5 rounded-lg appearance-none cursor-pointer accent-indigo-500 transition-all" />
                      </div>
                      <button onClick={togglePreview} className={`w-full py-4 rounded-[1.5rem] font-black uppercase text-[10px] tracking-widest transition-all ${isPreviewing ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-white/5 hover:bg-white/10 text-white border border-white/10'}`}>
                        {isPreviewing ? 'Stop Preview' : 'Audition Audio Mix'}
                      </button>
                   </div>
                </div>

                {/* Export Control */}
                <div className="glass p-8 rounded-[3.5rem] border border-white/5 bg-white/[0.01] shadow-inner">
                  <h3 className="text-[10px] font-black uppercase text-indigo-400 mb-6 tracking-widest flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"/> Export Matrix</h3>
                  <div className="flex flex-col gap-5">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="flex flex-col gap-2">
                        <label className="text-[8px] font-black text-gray-700 uppercase px-1">Resolution</label>
                        <select value={exportSettings.resolution} onChange={e => setExportSettings({...exportSettings, resolution: e.target.value as any})} className="bg-black/40 border border-white/10 rounded-xl px-3 py-3 text-[10px] font-black outline-none text-gray-400">
                          <option value="480p">SD (480p)</option><option value="720p">HD (720p)</option><option value="1080p">FHD (1080p)</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-[8px] font-black text-gray-700 uppercase px-1">Container</label>
                        <select value={exportSettings.format} onChange={e => setExportSettings({...exportSettings, format: e.target.value as any})} className="bg-black/40 border border-white/10 rounded-xl px-3 py-3 text-[10px] font-black outline-none text-gray-400">
                          <option value="video/webm">WebM</option><option value="video/mp4">MP4</option>
                        </select>
                      </div>
                    </div>
                    {media.videoUrl ? (
                      <a href={media.videoUrl} download={`VeloGen_Master_${Date.now()}.mp4`} className="w-full py-6 rounded-[2rem] gradient-bg text-white shadow-2xl shadow-indigo-500/30 flex items-center justify-center gap-3 text-xs font-black uppercase tracking-[0.2em] mt-auto">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
                        Download Master
                      </a>
                    ) : (
                      <div className="w-full py-6 rounded-[2rem] bg-white/5 border border-white/10 flex flex-col items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest text-gray-700 mt-auto border-dashed">
                         <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-20"><path d="M12 2v20M2 12h20"/></svg>
                         Awaiting Render
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Script Orchestrator Modal */}
        {showScriptModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/98 backdrop-blur-2xl animate-in fade-in zoom-in-95 duration-500">
            <div className="glass w-full max-w-2xl p-12 rounded-[5rem] shadow-[0_0_150px_rgba(99,102,241,0.15)] border border-white/10 relative overflow-hidden">
              <div className="absolute -top-24 -right-24 w-64 h-64 bg-indigo-500/10 rounded-full blur-[100px] pointer-events-none" />
              <div className="flex justify-between items-center mb-10 relative z-10">
                <div>
                  <h3 className="text-4xl font-black uppercase tracking-tighter text-white">Script Orchestrator</h3>
                  <p className="text-gray-500 text-[10px] mt-2 uppercase tracking-[0.5em] font-medium">Divide narratives into production beats.</p>
                </div>
                <div className="flex bg-white/5 p-1 rounded-2xl border border-white/10">
                  <button onClick={() => setImportTab('ai')} className={`px-6 py-3 rounded-xl text-[10px] font-black uppercase transition-all ${importTab === 'ai' ? 'bg-indigo-500 text-white shadow-lg' : 'text-gray-500 hover:text-white'}`}>AI Extraction</button>
                  <button onClick={() => setImportTab('json')} className={`px-6 py-3 rounded-xl text-[10px] font-black uppercase transition-all ${importTab === 'json' ? 'bg-indigo-500 text-white shadow-lg' : 'text-gray-500 hover:text-white'}`}>Raw Structure</button>
                </div>
              </div>
              
              <div className="relative group z-10">
                <div className="absolute top-4 left-6 flex gap-2 pointer-events-none opacity-40">
                  <div className="w-2 h-2 rounded-full bg-red-500"/>
                  <div className="w-2 h-2 rounded-full bg-yellow-500"/>
                  <div className="w-2 h-2 rounded-full bg-green-500"/>
                </div>
                <textarea 
                  value={scriptInput}
                  onChange={e => setScriptInput(e.target.value)}
                  placeholder={importTab === 'ai' ? "Paste your script with cues here...\n\nExample:\n00:00 [Cyber City] Alice enters living room looking for a pulse.\n00:45 Cut to kitchen where she finds Bob hiding.\n01:00 Bob: 'You shouldn't be here, Alice.'\n..." : "Paste a valid scene configuration JSON array..."}
                  className={`w-full h-80 bg-black/40 border border-white/10 rounded-[3rem] p-10 pt-12 text-sm outline-none focus:border-indigo-500/50 mb-10 transition-all scrollbar-hide resize-none leading-relaxed tracking-wide placeholder:text-gray-800 font-medium ${isAnalyzing ? 'opacity-30 pointer-events-none blur-sm' : ''}`}
                />
                {isAnalyzing && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-8 bg-black/40 rounded-[3rem] backdrop-blur-md">
                    <div className="relative">
                      <div className="w-20 h-20 border-4 border-indigo-500/10 border-t-indigo-500 rounded-full animate-spin" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-10 h-10 border-4 border-white/10 border-b-white rounded-full animate-spin-slow" />
                      </div>
                    </div>
                    <p className="text-xs font-black text-indigo-400 uppercase tracking-[0.6em] animate-pulse">Orchestrating Sequences...</p>
                  </div>
                )}
              </div>

              <div className="flex gap-6 relative z-10">
                <button onClick={() => setShowScriptModal(false)} className="flex-1 py-6 rounded-[2.5rem] bg-white/5 border border-white/10 font-black uppercase text-[10px] tracking-widest hover:bg-white/10 transition-all text-gray-500">Dismiss</button>
                <button 
                  onClick={handleImport} 
                  disabled={!scriptInput || isAnalyzing} 
                  className="flex-[2] py-6 gradient-bg rounded-[2.5rem] font-black uppercase text-[10px] tracking-widest shadow-2xl shadow-indigo-500/40 disabled:opacity-50 hover:scale-[1.02] active:scale-[0.98] transition-all"
                >
                  {importTab === 'ai' ? 'Perform Scene Analysis' : 'Inject Logic'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Other tabs follow similar layout patterns */}
        {tab === 'imagelab' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 h-full py-8">
            <div className="flex flex-col gap-8">
              <h2 className="text-4xl font-black tracking-tighter uppercase text-white">Visual Forge</h2>
              <div className="glass p-12 rounded-[4rem] border border-white/5 flex flex-col gap-10 bg-white/[0.01]">
                <textarea value={labPrompt} onChange={e => setLabPrompt(e.target.value)} className="w-full h-48 bg-transparent border-none text-2xl placeholder:text-gray-800 focus:ring-0 resize-none outline-none font-light leading-relaxed tracking-tight" placeholder="Imagine a reality..." />
                <div className="flex gap-5">
                  <button onClick={() => setIsEditing(!isEditing)} className={`flex-1 py-6 rounded-[2.5rem] font-black text-[10px] uppercase tracking-widest transition-all ${isEditing ? 'bg-indigo-500 text-white shadow-lg border-indigo-500/30 border' : 'bg-white/5 text-gray-500 border border-white/10'}`}>Edit Logic</button>
                  <button onClick={isEditing ? runImageEdit : runImageGen} className="flex-[2] py-6 gradient-bg rounded-[2.5rem] font-black text-white text-[10px] uppercase tracking-widest shadow-2xl shadow-indigo-500/40 hover:scale-[1.02] active:scale-[0.98] transition-all">Process Vision</button>
                </div>
              </div>
            </div>
            <div className="glass rounded-[5rem] border border-white/10 bg-black flex items-center justify-center p-20 relative overflow-hidden shadow-2xl">
               {labResult ? <img src={labResult} className="max-w-full max-h-full object-contain rounded-[3rem] shadow-[0_0_120px_rgba(0,0,0,1)] border border-white/5 animate-in fade-in scale-95 duration-1000" /> : <p className="text-gray-800 font-black italic uppercase tracking-[1.5em] opacity-10 text-lg">Null State</p>}
            </div>
          </div>
        )}

        {tab === 'assistant' && (
          <div className="flex flex-col h-[75vh] gap-8 max-w-5xl mx-auto w-full pt-4">
            <div className="flex-1 glass rounded-[4rem] border border-white/5 flex flex-col overflow-hidden bg-white/[0.01] shadow-2xl">
              <div className="flex-1 overflow-y-auto p-12 flex flex-col gap-10 custom-scrollbar scroll-smooth">
                {chatMessages.length === 0 && (
                  <div className="flex flex-col items-center justify-center h-full opacity-5 gap-8 select-none">
                    <svg width="100" height="100" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Z"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
                    <p className="text-2xl font-black uppercase tracking-[1.2em]">Neural Core</p>
                  </div>
                )}
                {chatMessages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-6 duration-700`}>
                    <div className={`max-w-[80%] p-10 rounded-[4rem] text-base leading-loose tracking-wide ${m.role === 'user' ? 'bg-indigo-500 text-white shadow-2xl shadow-indigo-500/30' : 'bg-white/5 border border-white/10 text-gray-300 shadow-inner'}`}>
                      {m.isThinking && <div className="text-[10px] font-black text-indigo-400 mb-6 uppercase tracking-[0.5em] flex items-center gap-4"><div className="w-3 h-3 rounded-full bg-indigo-500 animate-ping"/> Thought Stream Active</div>}
                      <p className="whitespace-pre-wrap">{m.text}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-10 bg-black/60 border-t border-white/10 flex items-center gap-8 backdrop-blur-xl">
                <input value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleChat()} placeholder="Inquire into the Neural Core..." className="flex-1 bg-white/5 border border-white/10 rounded-[2.5rem] py-6 px-10 outline-none transition-all focus:border-indigo-500/50 placeholder:text-gray-700 font-semibold text-lg" />
                <button onClick={() => setThinkingMode(!thinkingMode)} className={`px-8 py-4 rounded-2xl text-[11px] font-black uppercase border transition-all ${thinkingMode ? 'bg-indigo-500/20 text-indigo-400 border-indigo-500/50' : 'text-gray-700 border-white/10'}`}>Deep Thought</button>
                <button onClick={handleChat} className="p-6 rounded-[2.5rem] gradient-bg text-white hover:scale-110 active:scale-90 transition-all shadow-2xl shadow-indigo-500/50"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="5"><path d="M5 12h14M12 5l7 7-7 7"/></svg></button>
              </div>
            </div>
          </div>
        )}

        {tab === 'live' && (
          <div className="flex flex-col items-center justify-center min-h-[65vh] gap-20 text-center py-10">
            <div className={`w-80 h-80 rounded-full gradient-bg flex items-center justify-center shadow-[0_0_200px_rgba(99,102,241,0.4)] relative ${isLiveActive ? 'scale-110' : 'hover:scale-105'} transition-all duration-1000 cursor-pointer group`}>
              <div className={`absolute inset-0 rounded-full bg-indigo-500/40 animate-ping ${isLiveActive ? 'block' : 'hidden'}`} />
              <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" className="group-hover:rotate-12 transition-transform duration-500"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3M8 22h8"/></svg>
            </div>
            <div className="max-w-xl">
              <h2 className="text-7xl font-black mb-6 tracking-tighter uppercase text-white leading-none">Vocal Synthesis</h2>
              <p className="text-gray-500 mb-14 text-base leading-relaxed tracking-[0.3em] font-medium opacity-60">DIRECT NEURAL INTERFACE TO NATIVE AUDIO ENGINE. ZERO-LATENCY CREATIVE CONVERSATION.</p>
              <button onClick={toggleLive} className={`px-24 py-8 rounded-[4rem] font-black uppercase tracking-[0.5em] text-[12px] transition-all ${isLiveActive ? 'bg-red-500/10 text-red-500 border-2 border-red-500/30 hover:bg-red-500/20 shadow-[0_0_80px_rgba(239,68,68,0.2)]' : 'gradient-bg text-white shadow-[0_30px_100px_rgba(99,102,241,0.4)] hover:scale-105 active:scale-95'}`}>
                {isLiveActive ? 'Terminate Interface' : 'Initialize Voice Core'}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Synchronized Production Overlay */}
      {status !== GenerationStatus.IDLE && status !== GenerationStatus.SUCCESS && status !== GenerationStatus.ERROR && (
        <div className="fixed bottom-12 right-12 z-[100] glass p-10 rounded-[4rem] border border-indigo-500/40 min-w-[360px] shadow-[0_50px_120px_rgba(0,0,0,0.8)] animate-in slide-in-from-right-20 duration-1000">
          <p className="text-[11px] font-black uppercase text-indigo-400 mb-8 tracking-[0.4em] flex items-center gap-4"><div className="w-3 h-3 rounded-full bg-indigo-500 animate-pulse" /> Neural Stream Sync</p>
          <div className="flex flex-col gap-5">
            {steps.map((s, i) => (
              <div key={i} className={`flex items-center gap-5 text-sm transition-all duration-700 ${i === steps.length - 1 ? 'scale-105' : 'opacity-40 grayscale'}`}>
                <div className={`w-2.5 h-2.5 rounded-full ${i === steps.length - 1 ? 'bg-indigo-400 animate-ping' : 'bg-gray-700'}`} />
                <span className={i === steps.length - 1 ? 'text-indigo-500 font-black tracking-wider uppercase text-[10px]' : 'text-gray-600 font-bold uppercase text-[9px]'}>{s.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[150] glass px-12 py-6 rounded-[3rem] border border-red-500/60 bg-red-500/20 flex items-center gap-6 animate-bounce-in shadow-[0_0_100px_rgba(239,68,68,0.2)]">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="4"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <span className="text-base font-black text-red-100 uppercase tracking-[0.2em]">{error}</span>
          <button onClick={() => setError(null)} className="ml-8 text-gray-500 hover:text-white transition-colors rotate-0 hover:rotate-90">✕</button>
        </div>
      )}
    </div>
  );
}
