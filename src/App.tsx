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
  Code,
  Upload,
  X,
  MapPin,
  Flag,
  Play,
  ListFilter,
  Move
} from 'lucide-react';

// Constants
const CANVAS_WIDTH = 8000;
const CANVAS_HEIGHT = 4000;
const DEFAULT_CELL_SIZE = 40; // 200x100 grid

type Point = { r: number, c: number };
type Algorithm = 'BFS' | 'DFS' | 'Dijkstra' | 'Kruskal';

export default function App() {
  const [cellSize, setCellSize] = useState(DEFAULT_CELL_SIZE);
  const [grid, setGrid] = useState<number[][]>(() => 
    Array.from({ length: Math.ceil(CANVAS_HEIGHT / DEFAULT_CELL_SIZE) }, () => 
      Array(Math.ceil(CANVAS_WIDTH / DEFAULT_CELL_SIZE)).fill(0)
    )
  );
  
  const [startNode, setStartNode] = useState<Point>({ r: Math.ceil(CANVAS_HEIGHT / DEFAULT_CELL_SIZE) - 1, c: 0 });
  const [endNode, setEndNode] = useState<Point>({ r: 0, c: Math.ceil(CANVAS_WIDTH / DEFAULT_CELL_SIZE) - 1 });
  
  const [tool, setTool] = useState<'wall' | 'path' | 'start' | 'end' | 'move'>('wall');
  const [isDrawing, setIsDrawing] = useState(false);
  const [zoom, setZoom] = useState(0.25); // Start more zoomed out for ultra-wide
  const [pythonCode, setPythonCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState("");
  
  const [algorithm, setAlgorithm] = useState<Algorithm>('BFS');
  const [showSolverUI, setShowSolverUI] = useState(false);
  const [isSolving, setIsSolving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Refs for animation to bypass React re-render lag
  const visitedSetRef = useRef<Set<string>>(new Set());
  const pathRef = useRef<Point[]>([]);
  const isSolvingRef = useRef(false);

  // Refs for dragging entire maze
  const dragStartRef = useRef<{r: number, c: number} | null>(null);
  const dragGridSnapshotRef = useRef<number[][] | null>(null);

  // Initialize/Reset grid when cellSize changes
  useEffect(() => {
    const cols = Math.ceil(CANVAS_WIDTH / cellSize);
    const rows = Math.ceil(CANVAS_HEIGHT / cellSize);
    setGrid(Array.from({ length: rows }, () => Array(cols).fill(0)));
    
    // Clamp start/end to new bounds
    setStartNode(prev => ({ r: Math.min(prev.r, rows - 1), c: Math.min(prev.c, cols - 1) }));
    setEndNode(prev => {
      // If default (0,0) before, move to top-right
      if (prev.r === 0 && prev.c === 0 && cols > 1) return { r: 0, c: cols - 1 };
      return { r: Math.min(prev.r, rows - 1), c: Math.min(prev.c, cols - 1) };
    });
    
    clearVisualization();
  }, [cellSize]);

  const toggleResolution = () => {
    if (isSolving) return;
    const isEmpty = grid.every(row => row.every(cell => cell === 0));
    if (!isEmpty && !confirm("Changing resolution will clear your current maze. Continue?")) {
      return;
    }
    setCellSize(prev => prev === 20 ? 40 : 20);
  };

  const clearVisualization = useCallback(() => {
    visitedSetRef.current.clear();
    pathRef.current = [];
  }, []);

  // Draw the grid on canvas
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw grid lines
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let x = 0; x <= CANVAS_WIDTH; x += cellSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_HEIGHT);
    }
    for (let y = 0; y <= CANVAS_HEIGHT; y += cellSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_WIDTH, y);
    }
    ctx.stroke();

    // Draw cells
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    ctx.fillStyle = '#141414'; // Ink black

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] === 1) {
          ctx.fillRect(c * cellSize, r * cellSize, cellSize, cellSize);
        }
      }
    }

    // Draw Visited (Light Blue)
    ctx.fillStyle = 'rgba(56, 189, 248, 0.3)'; // semi transparent sky blue
    visitedSetRef.current.forEach(key => {
      const [r, c] = key.split(',').map(Number);
      ctx.fillRect(c * cellSize, r * cellSize, cellSize, cellSize);
    });

    // Draw Path (Yellow)
    if (pathRef.current.length > 0) {
      ctx.strokeStyle = '#eab308'; // yellow
      ctx.lineWidth = cellSize * 0.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pathRef.current.forEach((p, i) => {
        const x = p.c * cellSize + cellSize / 2;
        const y = p.r * cellSize + cellSize / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    // Draw Start Node
    ctx.fillStyle = '#22c55e'; // green-500
    ctx.fillRect(startNode.c * cellSize, startNode.r * cellSize, cellSize, cellSize);
    
    // Draw End Node
    ctx.fillStyle = '#ef4444'; // red-500
    ctx.fillRect(endNode.c * cellSize, endNode.r * cellSize, cellSize, cellSize);

  }, [grid, cellSize, startNode, endNode]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (isSolving) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (visitedSetRef.current.size > 0 || pathRef.current.length > 0) {
      clearVisualization();
      renderCanvas();
    }

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (CANVAS_WIDTH / rect.width);
    const y = (e.clientY - rect.top) * (CANVAS_HEIGHT / rect.height);
    
    const col = Math.floor(x / cellSize);
    const row = Math.floor(y / cellSize);

    if (row >= 0 && row < grid.length && col >= 0 && col < grid[0].length) {
      if (tool === 'start') {
        setStartNode({ r: row, c: col });
      } else if (tool === 'end') {
        setEndNode({ r: row, c: col });
      } else if (tool === 'move') {
        dragStartRef.current = { r: row, c: col };
        dragGridSnapshotRef.current = grid;
        setIsDrawing(true);
      } else {
        const newGrid = [...grid];
        newGrid[row][col] = tool === 'wall' ? 1 : 0;
        setGrid(newGrid);
        setIsDrawing(true);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDrawing || isSolving) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (CANVAS_WIDTH / rect.width);
    const y = (e.clientY - rect.top) * (CANVAS_HEIGHT / rect.height);
    
    const col = Math.floor(x / cellSize);
    const row = Math.floor(y / cellSize);

    if (row >= 0 && row < grid.length && col >= 0 && col < grid[0].length) {
      if (tool === 'move') {
        if (dragStartRef.current && dragGridSnapshotRef.current) {
          const dr = row - dragStartRef.current.r;
          const dc = col - dragStartRef.current.c;
          
          if (dr !== 0 || dc !== 0) {
            const rows = grid.length;
            const cols = grid[0].length;
            const newGrid = Array.from({ length: rows }, () => Array(cols).fill(0));
            const snapshot = dragGridSnapshotRef.current;
            
            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < cols; c++) {
                const srcR = r - dr;
                const srcC = c - dc;
                if (srcR >= 0 && srcR < rows && srcC >= 0 && srcC < cols) {
                  newGrid[r][c] = snapshot[srcR][srcC];
                }
              }
            }
            setGrid(newGrid);
          }
        }
      } else if (tool !== 'start' && tool !== 'end' && grid[row][col] !== (tool === 'wall' ? 1 : 0)) {
        const newGrid = [...grid];
        newGrid[row][col] = tool === 'wall' ? 1 : 0;
        setGrid(newGrid);
      }
    }
  };

  const handlePointerUp = () => {
    if (tool === 'move') {
      dragStartRef.current = null;
      dragGridSnapshotRef.current = null;
    }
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
    if (isSolving) return;
    const cols = Math.ceil(CANVAS_WIDTH / cellSize);
    const rows = Math.ceil(CANVAS_HEIGHT / cellSize);
    setGrid(Array.from({ length: rows }, () => Array(cols).fill(0)));
    clearVisualization();
    renderCanvas();
  };

  const handleImport = () => {
    setImportError("");
    try {
      const firstBracket = importText.indexOf('[');
      const lastBracket = importText.lastIndexOf(']');
      
      if (firstBracket === -1 || lastBracket === -1) {
        throw new Error("Could not find array brackets '[ ]' in text.");
      }
      
      let arrayStr = importText.substring(firstBracket, lastBracket + 1);
      // Remove any trailing commas before brackets e.g. [1, 2,] -> [1, 2]
      arrayStr = arrayStr.replace(/,\s*(?=[\]}])/g, '');
      
      const parsed = JSON.parse(arrayStr);
      
      if (!Array.isArray(parsed) || !Array.isArray(parsed[0])) {
        throw new Error("Parsed data is not a 2D array.");
      }
      
      // Update grid
      const rows = Math.ceil(CANVAS_HEIGHT / cellSize);
      const cols = Math.ceil(CANVAS_WIDTH / cellSize);
      
      setGrid(prev => {
        const newGrid = Array.from({ length: rows }, () => Array(cols).fill(0));
        for (let r = 0; r < Math.min(rows, parsed.length); r++) {
          for (let c = 0; c < Math.min(cols, parsed[r].length); c++) {
            newGrid[r][c] = parsed[r][c] ? 1 : 0;
          }
        }
        return newGrid;
      });
      
      setShowImport(false);
      setImportText("");
      clearVisualization();
      renderCanvas();
    } catch (err: any) {
      setImportError(err.message || "Failed to parse array.");
    }
  };

  const runSolver = async () => {
    if (isSolving || grid[startNode.r][startNode.c] === 1 || grid[endNode.r][endNode.c] === 1) {
      if (grid[startNode.r][startNode.c] === 1 || grid[endNode.r][endNode.c] === 1) {
        alert("Start and End must be on empty paths (0), not walls (1).");
      }
      return;
    }

    setIsSolving(true);
    isSolvingRef.current = true;
    setShowSolverUI(false);
    clearVisualization();
    renderCanvas();

    const getNeighbors = (r: number, c: number) => {
      // Prioritize moving towards the end slightly by just providing a standard order: Right, Down, Left, Up
      return [[r,c+1], [r+1,c], [r,c-1], [r-1,c]].filter(([nr, nc]) => 
        nr >= 0 && nr < grid.length && nc >= 0 && nc < grid[0].length && grid[nr][nc] === 0
      );
    };

    const delay = () => new Promise(res => requestAnimationFrame(res));
    const BATCH_SIZE = cellSize === 10 ? 800 : cellSize === 20 ? 300 : 100;
    
    let found = false;
    const parent = new Map<string, string>();
    let iters = 0;

    const serialize = (r: number, c: number) => `${r},${c}`;

    try {
      if (algorithm === 'BFS') {
        const q = [startNode];
        const visited = new Set<string>();
        visited.add(serialize(startNode.r, startNode.c));

        let ptr = 0;
        while (ptr < q.length && isSolvingRef.current) {
          const curr = q[ptr++];
          visitedSetRef.current.add(serialize(curr.r, curr.c));

          if (curr.r === endNode.r && curr.c === endNode.c) {
            found = true;
            break;
          }

          for (const [nr, nc] of getNeighbors(curr.r, curr.c)) {
            const key = serialize(nr, nc);
            if (!visited.has(key)) {
              visited.add(key);
              parent.set(key, serialize(curr.r, curr.c));
              q.push({r: nr, c: nc});
            }
          }

          if (++iters % BATCH_SIZE === 0) {
            renderCanvas();
            await delay();
          }
        }
      } 
      else if (algorithm === 'Dijkstra') {
        // Authentic Dijkstra implementation using a Min Priority Queue
        class MinHeap {
          heap: {r: number, c: number, dist: number}[] = [];
          push(item: {r: number, c: number, dist: number}) {
            this.heap.push(item);
            let idx = this.heap.length - 1;
            while (idx > 0) {
              let pIdx = Math.floor((idx - 1) / 2);
              if (this.heap[pIdx].dist <= this.heap[idx].dist) break;
              [this.heap[pIdx], this.heap[idx]] = [this.heap[idx], this.heap[pIdx]];
              idx = pIdx;
            }
          }
          pop() {
            const min = this.heap[0];
            const end = this.heap.pop();
            if (this.heap.length > 0 && end) {
              this.heap[0] = end;
              let idx = 0;
              while (true) {
                let left = 2 * idx + 1, right = 2 * idx + 2, swap = null;
                if (left < this.heap.length && this.heap[left].dist < this.heap[idx].dist) swap = left;
                if (right < this.heap.length && this.heap[right].dist < (swap === null ? this.heap[idx].dist : this.heap[left].dist)) swap = right;
                if (swap === null) break;
                [this.heap[idx], this.heap[swap]] = [this.heap[swap], this.heap[idx]];
                idx = swap;
              }
            }
            return min;
          }
        }

        const pq = new MinHeap();
        const dist = new Map<string, number>();
        pq.push({r: startNode.r, c: startNode.c, dist: 0});
        dist.set(serialize(startNode.r, startNode.c), 0);
        const visited = new Set<string>();

        while (pq.heap.length > 0 && isSolvingRef.current) {
          const curr = pq.pop()!;
          const currKey = serialize(curr.r, curr.c);
          
          if (visited.has(currKey)) continue;
          visited.add(currKey);
          visitedSetRef.current.add(currKey);

          if (curr.r === endNode.r && curr.c === endNode.c) {
            found = true;
            break;
          }

          for (const [nr, nc] of getNeighbors(curr.r, curr.c)) {
            const key = serialize(nr, nc);
            const newDist = curr.dist + 1;
            if (!dist.has(key) || newDist < dist.get(key)!) {
              dist.set(key, newDist);
              parent.set(key, currKey);
              pq.push({r: nr, c: nc, dist: newDist});
            }
          }

          if (++iters % BATCH_SIZE === 0) {
            renderCanvas();
            await delay();
          }
        }
      }
      else if (algorithm === 'DFS') {
        const stack = [startNode];
        const visited = new Set<string>();
        visited.add(serialize(startNode.r, startNode.c));

        while (stack.length > 0 && isSolvingRef.current) {
          const curr = stack.pop()!;
          visitedSetRef.current.add(serialize(curr.r, curr.c));

          if (curr.r === endNode.r && curr.c === endNode.c) {
            found = true;
            break;
          }

          for (const [nr, nc] of getNeighbors(curr.r, curr.c)) {
            const key = serialize(nr, nc);
            if (!visited.has(key)) {
              visited.add(key);
              parent.set(key, serialize(curr.r, curr.c));
              stack.push({r: nr, c: nc});
            }
          }

          if (++iters % BATCH_SIZE === 0) {
            renderCanvas();
            await delay();
          }
        }
      }
      else if (algorithm === 'Kruskal') {
        // Implement MST via Kruskal spanning over empty space. Let's animate building a tree.
        const startStr = serialize(startNode.r, startNode.c);

        // Map node indices
        const cols = grid[0].length;
        const id = (r: number, c: number) => r * cols + c;
        const parentUF = new Int32Array(grid.length * cols);
        for(let i=0; i<parentUF.length; i++) parentUF[i] = i;

        const find = (i: number): number => {
          if (parentUF[i] === i) return i;
          return parentUF[i] = find(parentUF[i]);
        };
        const union = (i: number, j: number) => {
          const rootI = find(i);
          const rootJ = find(j);
          if (rootI !== rootJ) { parentUF[rootI] = rootJ; return true; }
          return false;
        };

        const edges = [];
        for (let r=0; r<grid.length; r++) {
          for (let c=0; c<grid[0].length; c++) {
            if (grid[r][c] === 0) {
              if (r+1 < grid.length && grid[r+1][c]===0) edges.push([r,c,r+1,c]);
              if (c+1 < grid[0].length && grid[r][c+1]===0) edges.push([r,c,r,c+1]);
            }
          }
        }
        // Randomize
        for(let i = edges.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [edges[i], edges[j]] = [edges[j], edges[i]];
        }

        // MST Adjacency list
        const adj = new Map<string, Point[]>();

        for (const [r1,c1,r2,c2] of edges) {
           if (!isSolvingRef.current) break;
           const u = id(r1,c1);
           const v = id(r2,c2);
           if (union(u, v)) {
              visitedSetRef.current.add(serialize(r1,c1));
              visitedSetRef.current.add(serialize(r2,c2));
              
              const key1 = serialize(r1,c1);
              const key2 = serialize(r2,c2);
              if (!adj.has(key1)) adj.set(key1, []);
              if (!adj.has(key2)) adj.set(key2, []);
              adj.get(key1)!.push({r:r2, c:c2});
              adj.get(key2)!.push({r:r1, c:c1});

              if (++iters % BATCH_SIZE === 0) {
                renderCanvas();
                await delay();
              }
           }
        }

        // MST Built. Run BFS on MST to trace path.
        if (isSolvingRef.current && find(id(startNode.r, startNode.c)) === find(id(endNode.r, endNode.c))) {
          const q = [startNode];
          const visited = new Set<string>();
          visited.add(serialize(startNode.r, startNode.c));
          
          let ptr = 0;
          while(ptr < q.length) {
            const curr = q[ptr++];
            if (curr.r === endNode.r && curr.c === endNode.c) {
              found = true; break;
            }
            const key = serialize(curr.r, curr.c);
            const adjs = adj.get(key) || [];
            for (const n of adjs) {
              const nKey = serialize(n.r, n.c);
              if (!visited.has(nKey)) {
                visited.add(nKey);
                parent.set(nKey, key);
                q.push(n);
              }
            }
          }
        }
      }

      if (found && isSolvingRef.current) {
        let currStr = serialize(endNode.r, endNode.c);
        let currentPath = [];
        while (currStr && currStr !== serialize(startNode.r, startNode.c)) {
          const [r, c] = currStr.split(',').map(Number);
          currentPath.push({r, c});
          currStr = parent.get(currStr)!;
        }
        currentPath.push(startNode);
        pathRef.current = currentPath.reverse();
        renderCanvas();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSolving(false);
      isSolvingRef.current = false;
    }
  };

  const stopSolver = () => {
    setIsSolving(false);
    isSolvingRef.current = false;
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
            onClick={() => { setTool('wall'); setZoom(zoom); /* fake state trigger just in case */}} 
            icon={<Square className="w-5 h-5 fill-current" />} 
            label="Wall" 
          />
          <ToolButton 
            active={tool === 'path'} 
            onClick={() => setTool('path')} 
            icon={<Eraser className="w-5 h-5" />} 
            label="Path / Eraser" 
          />
          <ToolButton 
            active={tool === 'move'} 
            onClick={() => setTool('move')} 
            icon={<Move className="w-5 h-5" />} 
            label="Move Canvas" 
          />
          <div className="h-[1px] w-8 bg-black/10 my-1 mx-auto" />
          <ToolButton 
            active={tool === 'start'} 
            onClick={() => setTool('start')} 
            icon={<MapPin className="w-5 h-5 text-green-600" />} 
            label="Set Start (Green)" 
          />
          <ToolButton 
            active={tool === 'end'} 
            onClick={() => setTool('end')} 
            icon={<Flag className="w-5 h-5 text-red-600" />} 
            label="Set End (Red)" 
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
              onClick={() => setShowSolverUI(true)}
              disabled={isSolving}
              className="flex items-center gap-2 border border-[#141414] text-[#141414] px-4 py-1.5 text-xs font-mono uppercase tracking-widest hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors disabled:opacity-50"
            >
              <ListFilter className="w-3.5 h-3.5" />
              Algorithm Solver
            </button>
            <button 
              onClick={() => setShowImport(true)}
              disabled={isSolving}
              className="flex items-center gap-2 border border-[#141414] text-[#141414] px-4 py-1.5 text-xs font-mono uppercase tracking-widest hover:bg-[#141414] hover:text-[#E4E3E0] transition-colors disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Python
            </button>
            <button 
              onClick={generateCode}
              disabled={isSolving}
              className="flex items-center gap-2 bg-black text-white px-4 py-1.5 text-xs font-mono uppercase tracking-widest hover:bg-zinc-800 transition-colors disabled:opacity-50"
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

        {/* Solver Drawer Overlay */}
        <AnimatePresence>
          {showSolverUI && (
            <motion.div 
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="absolute top-0 right-0 h-full w-[450px] bg-[#E4E3E0] border-l border-[#141414] shadow-2xl z-30 flex flex-col"
            >
              <div className="p-6 border-b border-[#141414] bg-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Play className="w-4 h-4 text-emerald-600" />
                  <h3 className="font-mono text-sm tracking-widest uppercase font-bold">Pathfinder</h3>
                </div>
                <button 
                  onClick={() => setShowSolverUI(false)}
                  className="p-1 hover:bg-gray-100 transition-colors"
                >
                  <Minimize2 className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-auto p-6 flex flex-col gap-6">
                <div>
                  <h4 className="font-mono text-xs font-bold uppercase mb-4 opacity-60 tracking-widest">Select Algorithm</h4>
                  <div className="grid grid-cols-2 gap-2">
                    {(['BFS', 'DFS', 'Dijkstra', 'Kruskal'] as Algorithm[]).map((algo) => (
                      <button
                        key={algo}
                        onClick={() => setAlgorithm(algo)}
                        className={`font-mono text-xs uppercase tracking-widest p-4 border transition-colors ${
                          algorithm === algo 
                            ? 'bg-[#141414] text-white border-[#141414]' 
                            : 'bg-white border-[#141414]/30 hover:border-[#141414]'
                        }`}
                      >
                        {algo}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-white p-4 border border-[#141414]/20 border-dashed">
                  <h4 className="font-mono text-xs font-bold uppercase mb-2 text-[#141414]">Algorithm Details</h4>
                  <p className="font-mono text-[10px] text-gray-600 uppercase leading-relaxed">
                    {algorithm === 'BFS' && "Breadth-First Search: Explores equally in all directions. Guarantees the shortest path."}
                    {algorithm === 'DFS' && "Depth-First Search: Plunges deep into a path before backtracking. Does NOT guarantee shortest path."}
                    {algorithm === 'Dijkstra' && "Dijkstra: Identical to BFS on this uniform cost grid. Guarantees the shortest path."}
                    {algorithm === 'Kruskal' && "Kruskal's MST: Connects all empty spaces as a Minimum Spanning Tree before extracting the path between Start and End."}
                  </p>
                </div>

                <div className="bg-white p-4 border border-[#141414]/20">
                   <h4 className="font-mono text-xs font-bold uppercase text-[#141414] mb-2">Instructions</h4>
                   <ul className="font-mono text-[10px] text-gray-600 uppercase list-disc pl-4 flex flex-col gap-1">
                     <li>Place <span className="text-green-600 font-bold">Start</span> and <span className="text-red-600 font-bold">End</span> tools on canvas.</li>
                     <li>Wait for the visualizer to explore nodes (Light Blue).</li>
                     <li>Shortest path outputs in Yellow.</li>
                   </ul>
                </div>
              </div>

              <div className="p-6 border-t border-[#141414] bg-white flex gap-3">
                {isSolving ? (
                  <button 
                    onClick={stopSolver}
                    className="flex-1 h-12 bg-red-600 text-white flex items-center justify-center gap-3 font-mono text-xs uppercase tracking-widest hover:bg-red-700 transition-all active:scale-95"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    Stop solver
                  </button>
                ) : (
                  <button 
                    onClick={runSolver}
                    className="flex-1 h-12 bg-[#141414] text-[#E4E3E0] flex items-center justify-center gap-3 font-mono text-xs uppercase tracking-widest hover:bg-black transition-all active:scale-95"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Run Algorithm
                  </button>
                )}
                <button 
                  onClick={() => { clearVisualization(); renderCanvas(); }}
                  disabled={isSolving}
                  className="w-12 h-12 border border-[#141414] flex items-center justify-center hover:bg-black/5 transition-all text-[#141414] disabled:opacity-50"
                  title="Clear Overlay"
                >
                  <Eraser className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Import Modal Overlay */}
        <AnimatePresence>
          {showImport && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-[#E4E3E0]/80 backdrop-blur-sm z-40 flex items-center justify-center p-8"
            >
              <motion.div 
                initial={{ y: 20, scale: 0.95 }}
                animate={{ y: 0, scale: 1 }}
                exit={{ y: 20, scale: 0.95 }}
                className="w-full max-w-2xl bg-white border border-[#141414] shadow-[16px_16px_0px_#141414] flex flex-col"
              >
                <div className="p-6 border-b border-[#141414] flex items-center justify-between bg-[#E4E3E0]">
                  <h3 className="font-mono text-sm tracking-widest uppercase font-bold text-[#141414]">Import Python Array</h3>
                  <button 
                    onClick={() => setShowImport(false)}
                    className="p-1 hover:bg-black/10 transition-colors"
                  >
                    <X className="w-5 h-5 text-[#141414]" />
                  </button>
                </div>
                
                <div className="p-6 flex-1 flex flex-col gap-4">
                  <p className="font-mono text-xs opacity-70">
                    Paste your Python 2D array here. Example: <code className="bg-black/5 px-1 py-0.5 rounded">maze = [[1, 0], [0, 1]]</code>
                  </p>
                  
                  <textarea 
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    className="w-full h-64 border border-[#141414] p-4 font-mono text-xs bg-[#E4E3E0]/30 resize-none focus:outline-none focus:ring-1 focus:ring-black"
                    placeholder="maze = [&#10;  [1, 1, 1],&#10;  [0, 0, 0]&#10;]"
                  />
                  
                  {importError && (
                    <div className="text-red-600 font-mono text-xs font-bold px-4 py-2 border border-red-600 bg-red-50">
                      Error: {importError}
                    </div>
                  )}
                </div>
                
                <div className="p-6 border-t border-[#141414] flex justify-end gap-3 bg-[#E4E3E0]">
                  <button 
                    onClick={() => setShowImport(false)}
                    className="px-6 py-2 font-mono text-xs border border-[#141414] uppercase tracking-widest hover:bg-black/5 transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleImport}
                    className="flex items-center gap-2 px-6 py-2 font-mono text-xs bg-[#141414] text-[#E4E3E0] uppercase tracking-widest hover:bg-black transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Load Array
                  </button>
                </div>
              </motion.div>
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

