import React, { useState, useEffect } from 'react';
import { Plus, BookOpen, Layers, Trash2, RotateCw, ChevronRight, ChevronLeft, Cloud, CloudOff } from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';

// Safety check for environment variables provided by the platform
const getFirebaseConfig = () => {
  try {
    if (typeof __firebase_config !== 'undefined' && __firebase_config) {
      return JSON.parse(__firebase_config);
    }
  } catch (e) {
    console.warn("Firebase config parsing failed.");
  }
  return null;
};

const firebaseConfig = getFirebaseConfig();
const appId = typeof __app_id !== 'undefined' ? __app_id : 'german-vocab-app';

let app, auth, db;
if (firebaseConfig && firebaseConfig.apiKey) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

const App = () => {
  const [user, setUser] = useState(null);
  const [vocab, setVocab] = useState(() => {
    try {
      const saved = localStorage.getItem('de_vocab_cache');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });
  const [view, setView] = useState('list');
  const [german, setGerman] = useState('');
  const [plural, setPlural] = useState('');
  const [english, setEnglish] = useState('');
  const [context, setContext] = useState('');
  const [grammarTag, setGrammarTag] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [isTailwindLoaded, setIsTailwindLoaded] = useState(false);
  
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Aggressive Tailwind Injection to prevent the "weird" unstyled look
  useEffect(() => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css'; // Fallback to standard CSS if script fails
    document.head.appendChild(link);

    if (!document.getElementById('tailwind-cdn')) {
      const script = document.createElement('script');
      script.id = 'tailwind-cdn';
      script.src = 'https://cdn.tailwindcss.com';
      script.onload = () => setIsTailwindLoaded(true);
      document.head.appendChild(script);
    } else {
      setIsTailwindLoaded(true);
    }
  }, []);

  const GRAMMAR_OPTIONS = [
    "Noun (der/die/das)",
    "Verb: Nominative",
    "Verb: Akkusativ",
    "Verb: Dativ",
    "Verb: Irregular",
    "Adjective",
    "Preposition",
    "Phrase"
  ];

  useEffect(() => {
    if (!auth) return;
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth failed", error);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || !db) {
      setSyncing(false);
      return;
    }

    setSyncing(true);
    const vocabCol = collection(db, 'artifacts', appId, 'public', 'data', 'vocabulary');
    
    const unsubscribe = onSnapshot(vocabCol, 
      (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const sorted = data.sort((a, b) => b.createdAt - a.createdAt);
        setVocab(sorted);
        localStorage.setItem('de_vocab_cache', JSON.stringify(sorted));
        setSyncing(false);
      },
      (error) => {
        console.error("Sync error:", error);
        setSyncing(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const addWord = async (e) => {
    e.preventDefault();
    if (!german || !english) return;
    
    const id = Date.now().toString();
    const newEntry = {
      german: german.trim(),
      plural: grammarTag.includes("Noun") ? plural.trim() : '',
      english: english.trim(),
      context: context.trim(),
      tag: grammarTag,
      createdAt: Date.now(),
      createdBy: user?.uid || 'local-user'
    };

    if (db && user) {
      try {
        await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'vocabulary', id), newEntry);
      } catch (error) {
        console.error("Error adding word to cloud:", error);
      }
    } else {
      const updatedVocab = [newEntry, ...vocab];
      setVocab(updatedVocab);
      localStorage.setItem('de_vocab_cache', JSON.stringify(updatedVocab));
    }

    setGerman('');
    setPlural('');
    setEnglish('');
    setContext('');
    setGrammarTag('');
  };

  const deleteWord = async (id) => {
    if (db && user) {
      try {
        await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'vocabulary', id));
      } catch (error) {
        console.error("Error deleting word from cloud:", error);
      }
    } else {
      const updatedVocab = vocab.filter(w => w.id !== id);
      setVocab(updatedVocab);
      localStorage.setItem('de_vocab_cache', JSON.stringify(updatedVocab));
    }
  };

  const nextCard = () => {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % vocab.length);
  };

  const prevCard = () => {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + vocab.length) % vocab.length);
  };

  const getTagColor = (tag) => {
    if (tag.includes('Akkusativ')) return 'bg-blue-100 text-blue-700 border-blue-200';
    if (tag.includes('Dativ')) return 'bg-purple-100 text-purple-700 border-purple-200';
    if (tag.includes('Irregular')) return 'bg-red-100 text-red-700 border-red-200';
    if (tag.includes('Noun')) return 'bg-orange-100 text-orange-700 border-orange-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  // Prevent flash of unstyled content
  if (!isTailwindLoaded && !vocab.length) {
    return <div className="flex items-center justify-center min-h-screen">Lade Vokabeltrainer...</div>;
  }

  return (
    <div className="min-h-[100dvh] bg-gray-50 text-slate-900 font-sans antialiased overflow-x-hidden">
      <header className="bg-white border-b sticky top-0 z-30 px-4 py-3 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-black tracking-tight flex items-center gap-2">
            <span className="bg-yellow-400 px-2 py-0.5 rounded text-black text-xs uppercase">DE</span> Vocab
          </h1>
          {db ? (
            syncing ? <Cloud className="w-4 h-4 text-blue-400 animate-pulse" /> : <Cloud className="w-4 h-4 text-emerald-400" />
          ) : (
            <CloudOff className="w-4 h-4 text-slate-300" title="Offline Mode" />
          )}
        </div>
        <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
          <button onClick={() => setView('list')} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${view === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>List</button>
          <button onClick={() => { if(vocab.length > 0) { setView('study'); setCurrentIndex(0); setIsFlipped(false); }}} disabled={vocab.length === 0} className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${view === 'study' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'} disabled:opacity-30`}>Study</button>
        </div>
      </header>

      {!db && (
        <div className="bg-amber-100 border-b border-amber-200 p-2.5 text-[10px] sm:text-xs text-amber-800 text-center font-bold tracking-wide uppercase">
          Offline Mode: Saved locally
        </div>
      )}

      <main className="w-full max-w-none p-4 pb-24">
        {view === 'list' ? (
          <div className="space-y-8">
            <form onSubmit={addWord} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xl space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-1">German</label>
                  <input type="text" value={german} onChange={(e) => setGerman(e.target.value)} placeholder="der Apfel" className="w-full p-3 bg-gray-50 border border-gray-200 focus:ring-2 focus:ring-blue-500 rounded-xl outline-none transition-all text-sm font-medium text-slate-800" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-1">English</label>
                  <input type="text" value={english} onChange={(e) => setEnglish(e.target.value)} placeholder="the apple" className="w-full p-3 bg-gray-50 border border-gray-200 focus:ring-2 focus:ring-blue-500 rounded-xl outline-none transition-all text-sm font-medium text-slate-800" />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-1">Grammar Category</label>
                <div className="relative">
                  <select 
                    value={grammarTag} 
                    onChange={(e) => setGrammarTag(e.target.value)}
                    className="w-full p-3 bg-gray-50 border border-gray-200 focus:ring-2 focus:ring-blue-500 rounded-xl outline-none transition-all text-sm appearance-none font-medium text-slate-800"
                  >
                    <option value="">Select category...</option>
                    {GRAMMAR_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <ChevronLeft className="w-4 h-4 -rotate-90" />
                  </div>
                </div>
              </div>

              {grammarTag.includes("Noun") && (
                <div className="flex flex-col gap-1.5 animate-in slide-in-from-top-2 duration-200">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-1">Plural Form</label>
                  <input type="text" value={plural} onChange={(e) => setPlural(e.target.value)} placeholder="die Äpfel" className="w-full p-3 bg-gray-50 border border-gray-200 focus:ring-2 focus:ring-blue-500 rounded-xl outline-none transition-all text-sm font-medium text-slate-800" />
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 px-1">Sentence Context</label>
                <textarea value={context} onChange={(e) => setContext(e.target.value)} placeholder="Ich esse einen Apfel." className="w-full p-3 bg-gray-50 border border-gray-200 focus:ring-2 focus:ring-blue-500 rounded-xl outline-none transition-all text-sm h-20 resize-none font-medium text-slate-800" />
              </div>
              
              <button type="submit" className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-lg shadow-slate-200 uppercase tracking-widest text-xs">
                <Plus className="w-5 h-5" /> Add to Collection
              </button>
            </form>

            <div className="space-y-4">
              <div className="flex justify-between items-center px-1">
                <h2 className="font-black text-slate-800 text-xl tracking-tight">Collection</h2>
                <span className="text-[10px] font-black text-slate-400 bg-slate-200 px-2 py-1 rounded-full">{vocab.length} ITEMS</span>
              </div>
              
              <div className="grid gap-3">
                {vocab.map(item => (
                  <div key={item.id} className="bg-white p-5 rounded-2xl border border-slate-100 flex justify-between items-start group active:scale-[0.99] transition-all shadow-sm">
                    <div className="flex-1 min-w-0 pr-4">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <h3 className="font-bold text-slate-900 text-base">
                          {item.german}{item.plural ? `, ${item.plural}` : ''}
                        </h3>
                        {item.tag && (
                          <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md border tracking-tighter ${getTagColor(item.tag)}`}>
                            {item.tag}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500 text-sm font-medium">{item.english}</p>
                    </div>
                    <button onClick={() => deleteWord(item.id)} className="text-slate-200 hover:text-red-500 p-2 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center py-4 h-[calc(100dvh-120px)] overflow-hidden">
            <div className="w-full flex justify-between items-center mb-6 px-1">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Card {currentIndex + 1} / {vocab.length}</span>
              <div className="h-1.5 flex-1 mx-4 bg-slate-200 rounded-full overflow-hidden">
                <div className="h-full bg-slate-900 transition-all duration-300" style={{ width: `${((currentIndex + 1) / vocab.length) * 100}%` }} />
              </div>
            </div>
            
            <div onClick={() => setIsFlipped(!isFlipped)} className="w-full flex-1 max-h-[500px] perspective-1000 cursor-pointer touch-none select-none relative z-10">
              <div className={`relative w-full h-full flex items-center justify-center transition-transform duration-500 preserve-3d ${isFlipped ? 'rotate-y-180' : ''}`}>
                <div className="absolute inset-0 backface-hidden bg-white rounded-[3rem] border-4 border-white flex flex-col items-center justify-center p-8 text-center shadow-inner">
                  {vocab[currentIndex]?.tag && (
                    <span className={`text-[10px] font-black uppercase tracking-[0.2em] mb-8 px-4 py-2 rounded-full border ${getTagColor(vocab[currentIndex].tag)}`}>
                      {vocab[currentIndex].tag}
                    </span>
                  )}
                  <h2 className="text-4xl sm:text-5xl font-black text-slate-900 leading-[1.1] mb-2">{vocab[currentIndex]?.german}</h2>
                  {vocab[currentIndex]?.plural && (
                    <p className="mt-2 text-slate-400 font-bold text-xl italic tracking-tight">Pl: {vocab[currentIndex].plural}</p>
                  )}
                  <div className="absolute bottom-12 text-slate-200 flex flex-col items-center gap-2">
                    <RotateCw className="w-6 h-6 animate-spin-slow" /> 
                    <span className="text-[10px] font-black uppercase tracking-widest">Tap to flip</span>
                  </div>
                </div>
                
                <div className="absolute inset-0 backface-hidden bg-slate-900 text-white rounded-[3rem] flex flex-col items-center justify-center p-8 text-center rotate-y-180 shadow-2xl">
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-8">English Translation</span>
                  <h2 className="text-3xl sm:text-4xl font-black mb-8 text-yellow-400 leading-tight">{vocab[currentIndex]?.english}</h2>
                  {vocab[currentIndex]?.context && (
                    <div className="p-6 bg-white/5 rounded-[2rem] text-sm sm:text-base italic text-slate-300 border border-white/10 w-full leading-relaxed">
                      "{vocab[currentIndex].context}"
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex gap-4 mt-8 w-full px-1">
              <button onClick={(e) => { e.stopPropagation(); prevCard(); }} className="flex-1 bg-white border-2 border-slate-100 py-6 rounded-[2rem] flex items-center justify-center active:scale-95 shadow-sm transition-transform"><ChevronLeft className="w-8 h-8 text-slate-300" /></button>
              <button onClick={(e) => { e.stopPropagation(); nextCard(); }} className="flex-1 bg-slate-900 text-white py-6 rounded-[2rem] flex items-center justify-center active:scale-95 shadow-xl shadow-slate-200 transition-transform"><ChevronRight className="w-8 h-8" /></button>
            </div>
          </div>
        )}
      </main>

      <style dangerouslySetInnerHTML={{ __html: `
        .perspective-1000 { perspective: 1000px; }
        .preserve-3d { transform-style: preserve-3d; }
        .backface-hidden { backface-visibility: hidden; }
        .rotate-y-180 { transform: rotateY(180deg); }
        .animate-spin-slow { animation: spin 4s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        input, textarea, select { font-size: 16px !important; }
        button, .cursor-pointer { -webkit-tap-highlight-color: transparent; }
        @keyframes slideIn { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }
        .animate-in { animation: slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `}} />
    </div>
  );
};

export default App;