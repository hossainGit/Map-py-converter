/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Square, 
  Eraser, 
  RotateCcw, 
  Download, 
  Copy, 
  Trash2, 
  Check, 
  Settings2,
  Maximize2,
  Minimize2,
  Code
} from 'lucide-react';

// Constants
const CANVAS_WIDTH = 8000;
const CANVAS_HEIGHT = 2000;
const DEFAULT_CELL_SIZE = 40; // 100x100 grid

export default function App() {
  const [cellSize, setCellSize] = useState(DEFAULT_CELL_SIZE);
  const [grid, setGrid] = useState<number[][]>(() => 
    Array.from({ length: Math.ceil(CANVAS_HEIGHT / DEFAULT_CELL_SIZE) }, () => 
      Array(Math.ceil(CANVAS_WIDTH / DEFAULT_CELL_SIZE)).fill(0)
    )
  );
  
  const [tool, setTool] = useState<'wall' | 'path'>('wall');
  const [isDrawing, setIsDrawing] = useState(false);
  const [zoom, setZoom] = useState(0.25); // Start more zoomed out for ultra-wide
  const [pythonCode, setPythonCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showCode, setShowCode] = useState(false);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Initialize/Reset grid when cellSize changes
  useEffect(() => {
    const cols = Math.ceil(CANVAS_WIDTH / cellSize);
    const rows = Math.ceil(CANVAS_HEIGHT / cellSize);
    setGrid(Array.from({ length: rows }, () => Array(cols).fill(0)));
  }, [cellSize]);

  const toggleResolution = () => {
    const isEmpty = grid.every(row => row.every(cell => cell === 0));
    if (!isEmpty && !confirm("Changing resolution will clear your current maze. Continue?")) {
      return;
    }
    setCellSize(prev => prev === 20 ? 40 : 20);
  };

  // Draw the grid on canvas
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw cells
    const rows = grid.length;
    const cols = grid[0]?.length || 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] === 1) {
          ctx.fillStyle = '#141414'; // Ink black
          ctx.fillRect(c * cellSize, r * cellSize, cellSize, cellSize);
        } else {
          // Subtle grid pattern
          ctx.strokeStyle = '#e5e7eb';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(c * cellSize, r * cellSize, cellSize, cellSize);
        }
      }
    }
  }, [grid, cellSize]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const handlePointerDown = (e: React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (CANVAS_WIDTH / rect.width);
    const y = (e.clientY - rect.top) * (CANVAS_HEIGHT / rect.height);
    
    const col = Math.floor(x / cellSize);
    const row = Math.floor(y / cellSize);

    if (row >= 0 && row < grid.length && col >= 0 && col < grid[0].length) {
      const newGrid = [...grid];
      newGrid[row][col] = tool === 'wall' ? 1 : 0;
      setGrid(newGrid);
      setIsDrawing(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDrawing) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (CANVAS_WIDTH / rect.width);
    const y = (e.clientY - rect.top) * (CANVAS_HEIGHT / rect.height);
    
    const col = Math.floor(x / cellSize);
    const row = Math.floor(y / cellSize);

    if (row >= 0 && row < grid.length && col >= 0 && col < grid[0].length) {
      if (grid[row][col] !== (tool === 'wall' ? 1 : 0)) {
        const newGrid = [...grid];
        newGrid[row][col] = tool === 'wall' ? 1 : 0;
        setGrid(newGrid);
      }
    }
  };

  const handlePointerUp = () => {
    setIsDrawing(false);
  };

  const generateCode = () => {
    // Trim unused parts of the grid if necessary, but here we output the full grid
    let code = "maze = [\n";
    grid.forEach((row, i) => {
      code += `    [${row.join(", ")}]${i === grid.length - 1 ? "" : ","}\n`;
    });
    code += "]";
    setPythonCode(code);
    setShowCode(true);
  };

  const copyToClipboard = () => {
    if (pythonCode) {
      navigator.clipboard.writeText(pythonCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const clearGrid = () => {
    const cols = Math.ceil(CANVAS_WIDTH / cellSize);
    const rows = Math.ceil(CANVAS_HEIGHT / cellSize);
    setGrid(Array.from({ length: rows }, () => Array(cols).fill(0)));
  };

  return (
    <div className="flex h-screen w-full bg-[#E4E3E0] font-sans selection:bg-black selection:text-white">
      {/* Sidebar Toolrail */}
      <div className="w-16 flex flex-col items-center py-6 border-r border-[#141414] bg-[#E4E3E0] z-20">
        <div className="mb-8">
          <div className="w-10 h-10 bg-black flex items-center justify-center rounded-sm">
            <Maximize2 className="text-white w-6 h-6 rotate-45" />
          </div>
        </div>
        
        <div className="flex flex-col gap-4">
          <ToolButton 
            active={tool === 'wall'} 
            onClick={() => setTool('wall')} 
            icon={<Square className="w-5 h-5 fill-current" />} 
            label="Wall" 
          />
          <ToolButton 
            active={tool === 'path'} 
            onClick={() => setTool('path')} 
            icon={<Eraser className="w-5 h-5" />} 
            label="Path" 
          />
        </div>

        <div className="mt-auto flex flex-col gap-4">
          <ToolButton onClick={clearGrid} icon={<Trash2 className="w-5 h-5" />} label="Clear" />
          <ToolButton onClick={toggleResolution} icon={<Settings2 className="w-5 h-5" />} label={`Res: ${cellSize}px`} />
          <div className="h-[1px] w-8 bg-black/10 my-2" />
          <ToolButton onClick={() => setZoom(prev => Math.max(0.05, prev - 0.05))} icon={<Minimize2 className="w-5 h-5" />} label="Zoom Out" />
          <ToolButton onClick={() => setZoom(prev => Math.min(2, prev + 0.1))} icon={<Maximize2 className="w-5 h-5" />} label="Zoom In" />
          <ToolButton onClick={() => setZoom(0.25)} icon={<RotateCcw className="w-5 h-5" />} label="Reset Zoom" />
        </div>
      </div>

      <div className="flex-1 flex flex-col relative overflow-hidden">
        {/* Top Header */}
        <header className="h-14 border-b border-[#141414] flex items-center justify-between px-6 bg-[#E4E3E0]/80 backdrop-blur-sm z-10">
          <div className="flex items-center gap-4">
            <h1 className="font-mono text-sm tracking-tighter uppercase font-bold italic">MazeForge // System.v1</h1>
            <div className="h-4 w-[1px] bg-black/20" />
            <span className="font-mono text-[10px] opacity-60">GRID: {grid.length}x{grid[0]?.length}</span>
            <span className="font-mono text-[10px] opacity-60 ml-2">CELL: {cellSize}PX</span>
          </div>
          
          <div className="flex items-center gap-3">
            <button 
              onClick={generateCode}
              className="flex items-center gap-2 bg-black text-white px-4 py-1.5 text-xs font-mono uppercase tracking-widest hover:bg-zinc-800 transition-colors"
            >
              <Code className="w-3.5 h-3.5" />
              Generate Python
            </button>
          </div>
        </header>

        {/* Canvas Area */}
        <main 
          ref={containerRef}
          className="flex-1 overflow-auto bg-[#D1D0CC] p-8 pb-32 relative scrollbar-hide"
        >
          <div 
            className="shadow-[20px_20px_0px_#141414] bg-white inline-block origin-top-left transition-transform duration-200"
            style={{ transform: `scale(${zoom})` }}
          >
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="touch-none cursor-crosshair"
              style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT }}
            />
          </div>
          
          {/* Instructions Overlay */}
          <div className="fixed bottom-8 right-8 pointer-events-none opacity-40 mix-blend-multiply flex flex-col items-end">
            <span className="font-mono text-[10px] uppercase">Scroll to explore // Click to draw</span>
            <span className="font-mono text-[10px] uppercase">{CANVAS_WIDTH}x{CANVAS_HEIGHT} PX Superwide Space</span>
          </div>
        </main>

        {/* Code Drawer Overlay */}
        <AnimatePresence>
          {showCode && (
            <motion.div 
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="absolute top-0 right-0 h-full w-[450px] bg-white border-l border-[#141414] shadow-2xl z-30 flex flex-col"
            >
              <div className="p-6 border-b border-[#141414] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                  <h3 className="font-mono text-sm tracking-widest uppercase font-bold">Python Source</h3>
                </div>
                <button 
                  onClick={() => setShowCode(false)}
                  className="p-1 hover:bg-gray-100 transition-colors"
                >
                  <Minimize2 className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-auto bg-zinc-900 p-6">
                <pre className="font-mono text-xs text-green-400/90 whitespace-pre">
                  {pythonCode}
                </pre>
              </div>

              <div className="p-6 border-t border-[#141414] bg-[#E4E3E0] flex gap-3">
                <button 
                  onClick={copyToClipboard}
                  className="flex-1 h-12 bg-black text-white flex items-center justify-center gap-3 font-mono text-xs uppercase tracking-widest hover:bg-zinc-800 transition-all active:scale-95"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Code
                    </>
                  )}
                </button>
                <button 
                  onClick={() => {
                    const blob = new Blob([pythonCode || ''], { type: 'text/plain' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'maze.py';
                    a.click();
                  }}
                  className="w-12 h-12 border border-[#141414] flex items-center justify-center hover:bg-black hover:text-white transition-all"
                >
                  <Download className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function ToolButton({ 
  icon, 
  active, 
  onClick, 
  label 
}: { 
  icon: React.ReactNode; 
  active?: boolean; 
  onClick: () => void;
  label: string;
}) {
  return (
    <div className="group relative flex items-center justify-center">
      <button 
        onClick={onClick}
        className={`w-10 h-10 flex items-center justify-center transition-all ${
          active 
          ? 'bg-black text-white shadow-[4px_4px_0px_rgba(20,20,20,0.2)]' 
          : 'hover:bg-black/5 text-[#141414]'
        }`}
      >
        {icon}
      </button>
      <span className="absolute left-14 px-2 py-1 bg-black text-white text-[10px] font-mono whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none uppercase tracking-tighter">
        {label}
      </span>
    </div>
  );
}

