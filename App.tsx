
import React, { useState, useCallback } from 'react';
import GameCanvas from './components/GameCanvas';
import { GameState, GameStatus } from './types';
import { Trophy, RotateCcw, Play, Flame, Gem } from 'lucide-react';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState & { missReason?: 'miss' | 'timeout' }>({
    score: 0,
    highScore: parseInt(localStorage.getItem('gemini_hoops_highscore') || '0'),
    status: GameStatus.START_MENU,
    feedback: "",
    streak: 0,
    isSwish: false,
    missReason: undefined
  });

  const startGame = () => {
    setGameState(prev => ({ ...prev, status: GameStatus.IDLE, score: 0, streak: 0, missReason: undefined }));
  };

  const handleScore = useCallback((isSwish: boolean) => {
    setGameState(prev => {
      let multiplier = 1;
      if (prev.streak >= 20) multiplier = 8;
      else if (prev.streak >= 10) multiplier = 4;
      else if (prev.streak >= 5) multiplier = 2;
      
      const points = (isSwish ? 2 : 1) * multiplier;
      const newScore = prev.score + points;
      const newStreak = prev.streak + 1;
      const newHighScore = Math.max(newScore, prev.highScore);
      localStorage.setItem('gemini_hoops_highscore', newHighScore.toString());
      
      return {
        ...prev,
        score: newScore,
        highScore: newHighScore,
        status: GameStatus.SCORED,
        streak: newStreak,
        isSwish: isSwish,
        missReason: undefined
      };
    });
  }, []);

  const handleMiss = useCallback((reason?: 'miss' | 'timeout') => {
    setGameState(prev => ({
      ...prev,
      score: 0,
      streak: 0,
      status: GameStatus.MISSED,
      missReason: reason
    }));
  }, []);

  const handleStatusChange = useCallback((status: GameStatus) => {
    setGameState(prev => {
        if (prev.status === GameStatus.START_MENU && status !== GameStatus.IDLE) return prev;
        return { ...prev, status };
    });
  }, []);

  const getHeaderColorClass = () => {
    if (gameState.streak >= 20) return 'border-cyan-500/30 bg-cyan-950/20';
    if (gameState.streak >= 10) return 'border-orange-500/30 bg-orange-950/20';
    return 'border-slate-800 bg-slate-900/50';
  };

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-700 ${gameState.streak >= 20 ? 'bg-cyan-950/30' : (gameState.streak >= 10 ? 'bg-orange-950/20' : 'bg-slate-950')} text-white selection:bg-orange-500 font-sans select-none`}>
      <header className={`p-4 md:p-6 flex justify-between items-center backdrop-blur-md border-b sticky top-0 z-20 transition-all duration-500 ${gameState.status === GameStatus.START_MENU ? 'opacity-0 pointer-events-none' : 'opacity-100'} ${getHeaderColorClass()}`}>
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-all duration-500 ${gameState.streak >= 20 ? 'bg-cyan-500 shadow-cyan-500/40' : (gameState.streak >= 10 ? 'bg-orange-500 shadow-orange-500/40' : 'bg-orange-500 shadow-orange-500/40')}`}>
            <Trophy className="text-white w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Gemini Hoops</h1>
            <div className="flex items-center gap-2">
                {gameState.streak >= 5 && (
                    <div className={`flex items-center gap-1 px-1.5 py-0.5 rounded animate-pulse transition-colors ${gameState.streak >= 20 ? 'bg-cyan-500/20 text-cyan-400' : (gameState.streak >= 10 ? 'bg-yellow-500/20 text-yellow-500' : 'bg-orange-500/20 text-orange-500')}`}>
                        {gameState.streak >= 20 ? <Gem size={10} fill="currentColor" /> : <Flame size={10} fill="currentColor" />}
                        <span className="text-[10px] font-black uppercase">
                            {gameState.streak >= 20 ? 'DIAMOND!' : (gameState.streak >= 10 ? 'FIREBALL!' : 'TRAIL MODE')}
                        </span>
                    </div>
                )}
            </div>
          </div>
        </div>

        <div className="flex gap-6">
          <div className="text-center">
            <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Score</p>
            <p className={`text-2xl font-black transition-colors ${gameState.streak >= 20 ? 'text-cyan-400' : (gameState.streak >= 10 ? 'text-yellow-500' : 'text-orange-500')}`}>{gameState.score}</p>
          </div>
          <div className="text-center">
            <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Streak</p>
            <p className={`text-2xl font-black transition-colors ${gameState.streak >= 20 ? 'text-cyan-300' : 'text-blue-400'}`}>{gameState.streak}</p>
          </div>
        </div>
      </header>

      <main className="flex-1 relative overflow-hidden flex flex-col">
        {gameState.status === GameStatus.START_MENU && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/40 backdrop-blur-sm px-6">
                <div className="relative mb-12 flex flex-col items-center text-center">
                    <div className="w-20 h-20 bg-orange-500 rounded-full flex items-center justify-center mb-6 shadow-[0_0_50px_rgba(249,115,22,0.4)] animate-pulse">
                        <Trophy size={40} className="text-white" />
                    </div>
                    <h1 className="text-5xl md:text-7xl font-black italic tracking-tighter mb-2 drop-shadow-2xl">
                        GEMINI <span className="text-orange-500">HOOPS</span>
                    </h1>
                </div>

                <div className="mb-12 w-full max-w-xs">
                    <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-3xl text-center shadow-xl">
                        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.2em] mb-1">Personal Best</p>
                        <p className="text-4xl font-black text-emerald-400 tabular-nums">{gameState.highScore}</p>
                    </div>
                </div>

                <button 
                    onClick={startGame}
                    className="group relative flex items-center gap-4 px-12 py-6 bg-orange-500 hover:bg-orange-400 text-white rounded-full font-black text-2xl tracking-tight transition-all active:scale-95 shadow-[0_15px_35px_rgba(249,115,22,0.3)] hover:shadow-[0_20px_45px_rgba(249,115,22,0.4)]"
                >
                    <Play fill="currentColor" size={28} />
                    START GAME
                </button>
            </div>
        )}

        <GameCanvas 
          status={gameState.status}
          score={gameState.score}
          streak={gameState.streak}
          onScore={handleScore} 
          onMiss={handleMiss}
          onStatusChange={handleStatusChange}
        />

        <div className="absolute top-10 left-1/2 -translate-x-1/2 pointer-events-none z-10 flex flex-col items-center gap-2 w-full">
          {gameState.status === GameStatus.SCORED && (
             <div className="flex flex-col items-center animate-in zoom-in slide-in-from-top-4 duration-300">
                {gameState.streak >= 20 ? (
                  <p className="text-4xl font-black text-cyan-400 italic tracking-tighter uppercase drop-shadow-[0_0_20px_rgba(34,211,238,0.7)]">DIAMOND MODE! x8</p>
                ) : gameState.streak >= 10 ? (
                  <p className="text-4xl font-black text-yellow-400 italic tracking-tighter uppercase drop-shadow-[0_0_20px_rgba(234,179,8,0.6)]">FIREBALL MODE! x4</p>
                ) : gameState.streak >= 5 ? (
                  <p className="text-3xl font-black text-orange-400 italic tracking-tighter uppercase">TRAIL MODE! x2</p>
                ) : (
                  <>
                    {gameState.isSwish && (
                        <p className="text-3xl font-black text-emerald-400 italic tracking-tighter uppercase drop-shadow-[0_0_15px_rgba(16,185,129,0.5)]">SWISH! +2</p>
                    )}
                    {!gameState.isSwish && (
                        <p className="text-2xl font-black text-white italic tracking-tighter uppercase">GREAT SHOT! +1</p>
                    )}
                  </>
                )}
                {gameState.streak > 1 && (
                    <p className={`font-bold text-sm tracking-widest ${gameState.streak >= 20 ? 'text-cyan-400' : (gameState.streak >= 10 ? 'text-yellow-500' : 'text-orange-500')}`}>
                      {gameState.streak} STRAIGHT BUCKETS!
                    </p>
                )}
             </div>
          )}

          {gameState.status === GameStatus.MISSED && (
            <div className="flex flex-col items-center animate-in zoom-in slide-in-from-top-4 duration-300">
              <div className="bg-red-600/90 text-white px-8 py-4 rounded-3xl shadow-[0_0_50px_rgba(239,68,68,0.4)] flex flex-col items-center border border-red-500/50 backdrop-blur-sm">
                <p className="text-5xl font-black italic tracking-tighter uppercase leading-none">MISSED!</p>
                {gameState.missReason === 'timeout' && (
                  <p className="text-lg font-black text-red-100 italic tracking-tight uppercase mt-1">TIME'S UP</p>
                )}
              </div>
              <p className="text-sm font-bold text-slate-400 tracking-widest mt-4 uppercase animate-bounce">
                {gameState.missReason === 'timeout' ? 'GOTTA BE FASTER!' : 'TRY AGAIN!'}
              </p>
            </div>
          )}
        </div>
      </main>

      <footer className={`p-4 bg-slate-950 flex justify-center border-t border-slate-900 transition-opacity duration-500 ${gameState.status === GameStatus.START_MENU ? 'opacity-0' : 'opacity-100'}`}>
        <button 
          onClick={() => setGameState(prev => ({ ...prev, status: GameStatus.START_MENU }))}
          className="flex items-center gap-2 px-6 py-3 bg-slate-800/50 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-700/50 rounded-xl transition-all font-bold text-sm"
        >
          <RotateCcw size={18} />
          MENU
        </button>
      </footer>
    </div>
  );
};

export default App;
