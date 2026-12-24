
import React, { useState } from 'react';
import { MEDITATIONS } from './constants';
import MeditationCard from './components/MeditationCard';

const App: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredMeditations = MEDITATIONS.filter(m => 
    m.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-200">
              <i className="fas fa-om text-xl"></i>
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 font-serif">ZenChorus</h1>
              <p className="text-xs text-slate-500 font-medium tracking-wide uppercase">Meditation Generator</p>
            </div>
          </div>

          <div className="hidden md:flex items-center bg-slate-100 rounded-full px-4 py-2 w-96">
            <i className="fas fa-search text-slate-400 mr-2"></i>
            <input 
              type="text" 
              placeholder="Search meditations..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-transparent border-none focus:outline-none focus:ring-0 text-sm w-full text-slate-600"
            />
          </div>
          
          <div className="flex items-center gap-4">
            <a 
              href="https://ai.google.dev" 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-xs font-semibold text-slate-400 hover:text-indigo-600 transition-colors uppercase tracking-widest"
            >
              Powered by Gemini
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
          <h2 className="text-4xl md:text-5xl font-bold text-slate-900 mb-6 font-serif max-w-3xl mx-auto leading-tight">
            Create Harmonic Group Meditations with AI
          </h2>
          <p className="text-lg text-slate-500 max-w-2xl mx-auto mb-10 leading-relaxed">
            Generate professional stitched audio tracks for communal rituals. 
            Combines distinct leader voices with synchronized group choruses for a truly immersive experience.
          </p>
          
          <div className="flex flex-wrap justify-center gap-4">
            <div className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-700 rounded-full text-sm font-medium">
              <i className="fas fa-microphone-lines"></i>
              High Fidelity TTS
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 rounded-full text-sm font-medium">
              <i className="fas fa-users"></i>
              Simulated Chorus
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 text-amber-700 rounded-full text-sm font-medium">
              <i className="fas fa-file-audio"></i>
              WAV Export
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="md:hidden mb-8">
           <div className="flex items-center bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm">
            <i className="fas fa-search text-slate-400 mr-2"></i>
            <input 
              type="text" 
              placeholder="Search meditations..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-transparent border-none focus:outline-none focus:ring-0 text-sm w-full text-slate-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredMeditations.length > 0 ? (
            filteredMeditations.map((meditation, index) => (
              <MeditationCard key={index} meditation={meditation} />
            ))
          ) : (
            <div className="col-span-full py-20 text-center">
              <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                <i className="fas fa-search text-3xl"></i>
              </div>
              <p className="text-slate-500 font-medium">No meditations found matching your search.</p>
              <button 
                onClick={() => setSearchTerm('')}
                className="mt-4 text-indigo-600 font-semibold hover:text-indigo-700 underline underline-offset-4"
              >
                Clear search filter
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
                <i className="fas fa-om"></i>
              </div>
              <span className="text-lg font-bold text-white font-serif">ZenChorus</span>
            </div>
            
            <p className="text-sm">
              © 2024 ZenChorus. Designed for spiritual leadership and communal growth.
            </p>

            <div className="flex items-center gap-6">
              <a href="#" className="hover:text-white transition-colors"><i className="fab fa-github"></i></a>
              <a href="#" className="hover:text-white transition-colors"><i className="fab fa-twitter"></i></a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
