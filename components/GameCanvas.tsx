
import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Vector2D, Ball, Hoop, GameStatus, Particle } from '../types';
import * as Constants from '../constants';

interface NetNode extends Vector2D {
  originX: number;
  originY: number;
  vx: number;
  vy: number;
}

interface GameCanvasProps {
  status: GameStatus;
  score: number;
  streak: number;
  onScore: (isSwish: boolean) => void;
  onMiss: (reason?: 'miss' | 'timeout') => void;
  onStatusChange: (status: GameStatus) => void;
}

const NET_ROWS = 6;
const NET_COLS = 8;
const NET_STIFFNESS = 0.22;
const NET_DAMPING = 0.75;
const TRAIL_MAX_LENGTH = 12;
const FIRE_TRAIL_MAX_LENGTH = 20;
const DIAMOND_TRAIL_MAX_LENGTH = 30;
const SHOT_TIMEOUT = 5000; 

const GameCanvas: React.FC<GameCanvasProps> = ({ status, score, streak, onScore, onMiss, onStatusChange }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(SHOT_TIMEOUT);
  
  // Görsel modun (trail, ateş vb.) sadece tur başında değişmesi için yerel state
  const [displayStreak, setDisplayStreak] = useState<number>(0);

  const [ball, setBall] = useState<Ball>({
    pos: { x: 100, y: 0 },
    vel: { x: 0, y: 0 },
    radius: Constants.BALL_RADIUS,
    angle: 0,
    isDragging: false,
    isFired: false,
    hasHitRim: false,
    trail: []
  });
  
  const [dragStart, setDragStart] = useState<Vector2D | null>(null);
  const [currentMousePos, setCurrentMousePos] = useState<Vector2D | null>(null);
  const [hoop, setHoop] = useState<Hoop>({
    x: 0,
    y: 0,
    rimWidth: 60,
    backboardWidth: 10,
    backboardHeight: 112
  });

  const netNodesRef = useRef<NetNode[][]>([]);
  const requestRef = useRef<number>(0);
  const scoreCheckedRef = useRef<boolean>(false);
  const resetTimerRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(performance.now());
  const isTimeoutProcessed = useRef<boolean>(false);

  // Top Modları (Mevcut turdaki displayStreak'e göre belirlenir)
  const isTrailball = displayStreak >= 5 && displayStreak < 10;
  const isFireball = displayStreak >= 10 && displayStreak < 20;
  const isDiamondball = displayStreak >= 20;

  // Yeni top yerleştirildiğinde (IDLE durumuna geçildiğinde) modu güncelle
  useEffect(() => {
    if (status === GameStatus.IDLE) {
      setDisplayStreak(streak);
    }
  }, [status, streak]);

  const getTrajectoryLength = () => {
    if (isDiamondball) return 6;    
    if (isFireball) return 10;     
    if (isTrailball) return 14;    
    return 20;                     
  };

  const createBurst = (x: number, y: number, color: string, type: 'normal' | 'fire' | 'diamond' = 'normal') => {
    const newParticles: Particle[] = [];
    if (type === 'diamond') {
      for (let i = 0; i < 60; i++) {
        const pColor = ['#ffffff', '#22d3ee', '#3b82f6', '#60a5fa'][Math.floor(Math.random() * 4)];
        newParticles.push({
          pos: { x, y },
          vel: { x: (Math.random() - 0.5) * 18, y: (Math.random() - 0.5) * 18 },
          life: 1.2,
          color: pColor,
          size: Math.random() * 5 + 2
        });
      }
    } else if (type === 'fire') {
      for (let i = 0; i < 40; i++) {
        const pColor = ['#ffffff', '#fde047', '#f97316', '#ef4444'][Math.floor(Math.random() * 4)];
        newParticles.push({
          pos: { x, y },
          vel: { x: (Math.random() - 0.5) * 12, y: (Math.random() - 0.5) * 12 },
          life: 1.0,
          color: pColor,
          size: Math.random() * 6 + 2
        });
      }
    } else {
      for (let i = 0; i < 15; i++) {
        newParticles.push({
          pos: { x, y },
          vel: { x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 8 },
          life: 1.0,
          color,
          size: Math.random() * 4 + 2
        });
      }
    }
    setParticles(prev => [...prev, ...newParticles]);
  };

  const createSparkle = (x: number, y: number, mode: 'fire' | 'diamond') => {
    const colors = mode === 'diamond' ? ['#ffffff', '#22d3ee', '#60a5fa'] : ['#ffffff', '#fde047', '#f97316', '#ef4444'];
    return {
      pos: { x, y },
      vel: { x: (Math.random() - 0.5) * (mode === 'diamond' ? 3 : 2), y: (Math.random() - 0.5) * (mode === 'diamond' ? 3 : 2) - (mode === 'fire' ? 1 : 0) },
      life: 0.6 + Math.random() * 0.4,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: Math.random() * 5 + 1
    };
  };

  const initNet = useCallback((hoopObj: Hoop) => {
    const nodes: NetNode[][] = [];
    const netHeight = 56; 
    const netBottomWidth = hoopObj.rimWidth * 0.5;
    for (let r = 0; r < NET_ROWS; r++) {
      const row: NetNode[] = [];
      const ratio = r / (NET_ROWS - 1);
      const currentY = hoopObj.y + netHeight * ratio;
      const currentWidth = hoopObj.rimWidth - (hoopObj.rimWidth - netBottomWidth) * ratio;
      const startX = hoopObj.x + (hoopObj.rimWidth - currentWidth) / 2;
      for (let c = 0; c < NET_COLS; c++) {
        const x = startX + (currentWidth / (NET_COLS - 1)) * c;
        row.push({ x, y: currentY, originX: x, originY: currentY, vx: 0, vy: 0 });
      }
      nodes.push(row);
    }
    netNodesRef.current = nodes;
  }, []);

  const getRandomBallPosition = useCallback((canvasWidth: number, canvasHeight: number, hoopObj: Hoop): Vector2D => {
    const minX = Constants.BALL_RADIUS * 2;
    const maxX = Math.min(canvasWidth * 0.4, hoopObj.x - 150);
    const minY = canvasHeight * 0.45;
    const maxY = canvasHeight - Constants.BALL_RADIUS * 4;
    return { x: Math.random() * (maxX - minX) + minX, y: Math.random() * (maxY - minY) + minY };
  }, []);

  const resetBall = useCallback(() => {
    if (resetTimerRef.current) { clearTimeout(resetTimerRef.current); resetTimerRef.current = null; }
    if (!canvasRef.current) return;
    const h = canvasRef.current.height;
    const w = canvasRef.current.width;
    const newPos = getRandomBallPosition(w, h, hoop);
    
    isTimeoutProcessed.current = false;

    setBall({
      pos: newPos, vel: { x: 0, y: 0 }, radius: Constants.BALL_RADIUS, angle: 0,
      isDragging: false, isFired: false, hasHitRim: false, trail: []
    });
    scoreCheckedRef.current = false;
    setTimeLeft(SHOT_TIMEOUT);
    onStatusChange(GameStatus.IDLE);
    initNet(hoop);
  }, [onStatusChange, hoop, getRandomBallPosition, initNet]);

  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        const w = window.innerWidth;
        const h = window.innerHeight * 0.8;
        canvasRef.current.width = w;
        canvasRef.current.height = h;
        const currentHoop = { x: w - 75, y: h * 0.35, rimWidth: 60, backboardWidth: 10, backboardHeight: 112 };
        setHoop(currentHoop);
        initNet(currentHoop);
        const initialPos = getRandomBallPosition(w, h, currentHoop);
        setBall(prev => ({ ...prev, pos: initialPos, trail: [] }));
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, [getRandomBallPosition, initNet]);

  const update = useCallback((time: number) => {
    const dt = time - lastTimeRef.current;
    lastTimeRef.current = time;

    if (!isTimeoutProcessed.current && (status === GameStatus.IDLE || status === GameStatus.DRAGGING)) {
      setTimeLeft(prev => {
        const next = prev - dt;
        if (next <= 0) {
          isTimeoutProcessed.current = true;
          setBall(b => ({ ...b, isDragging: false, isFired: false, trail: [] }));
          setDragStart(null);
          setCurrentMousePos(null);
          setDisplayStreak(0); // Kaçırıldığında efekti anında sil

          onMiss('timeout');
          
          setTimeout(() => {
            resetBall();
          }, 2000);
          
          return 0;
        }
        return next;
      });
    }

    setParticles(prev => prev
      .map(p => {
        const isSmoke = p.color.startsWith('#47') || p.color.startsWith('#33') || p.color.startsWith('#1e');
        const isDiamond = p.color === '#ffffff' || p.color === '#22d3ee' || p.color === '#3b82f6';
        return {
          ...p,
          pos: { x: p.pos.x + p.vel.x, y: p.pos.y + p.vel.y },
          vel: { x: p.vel.x * (isSmoke ? 0.98 : (isDiamond ? 0.99 : 1)), y: p.vel.y + (isSmoke ? -0.05 : 0.12) },
          size: isSmoke ? p.size + 0.1 : (isDiamond ? p.size * 0.98 : p.size),
          life: p.life - (isSmoke ? 0.015 : (isDiamond ? 0.02 : 0.025))
        };
      })
      .filter(p => p.life > 0)
    );

    let currentBallPos = { ...ball.pos };
    let currentBallVel = { ...ball.vel };
    let newTrail = [...ball.trail];

    if (ball.isFired && !ball.isDragging) {
      let maxLen = TRAIL_MAX_LENGTH;
      if (isFireball) maxLen = FIRE_TRAIL_MAX_LENGTH;
      if (isDiamondball) maxLen = DIAMOND_TRAIL_MAX_LENGTH;
      if (displayStreak >= 5) {
        newTrail.unshift({ ...ball.pos });
        if (newTrail.length > maxLen) newTrail.pop();
      } else { newTrail = []; }

      if (isFireball) setParticles(prev => [...prev, createSparkle(ball.pos.x, ball.pos.y, 'fire')]);
      else if (isDiamondball) setParticles(prev => [...prev, createSparkle(ball.pos.x, ball.pos.y, 'diamond')]);

      setBall(prev => {
        let newX = prev.pos.x + prev.vel.x;
        let newY = prev.pos.y + prev.vel.y;
        let newVelX = prev.vel.x;
        let newVelY = prev.vel.y + Constants.GRAVITY;
        let newAngle = prev.angle + newVelX * 0.025;
        let newHasHitRim = prev.hasHitRim;

        if (canvasRef.current && (newX - prev.radius > canvasRef.current.width || newX + prev.radius < 0)) {
          setTimeout(() => { 
            if (!scoreCheckedRef.current) {
                setDisplayStreak(0); // Miss durumunda efekti anında sil
                onMiss('miss');
            }
            resetBall(); 
          }, 0);
          return prev;
        }

        if (canvasRef.current && newY + prev.radius > canvasRef.current.height) {
          newY = canvasRef.current.height - prev.radius;
          newVelY *= -Constants.BOUNCE_ELASTICITY;
          newVelX *= Constants.FRICTION;
        }

        const checkRimPoint = (pt: Vector2D) => {
          const dx = newX - pt.x; const dy = newY - pt.y;
          const distance = Math.hypot(dx, dy);
          const minDistance = prev.radius + Constants.RIM_THICKNESS / 2;
          if (distance < minDistance) {
            newHasHitRim = true;
            const nx = dx / distance; const ny = dy / distance;
            newX = pt.x + nx * minDistance; newY = pt.y + ny * minDistance;
            const dot = newVelX * nx + newVelY * ny;
            newVelX = (newVelX - 2 * dot * nx) * Constants.BOUNCE_ELASTICITY;
            newVelY = (newVelY - 2 * dot * ny) * Constants.BOUNCE_ELASTICITY;
          }
        };

        checkRimPoint({ x: hoop.x, y: hoop.y });
        checkRimPoint({ x: hoop.x + hoop.rimWidth, y: hoop.y });

        const boardX = hoop.x + hoop.rimWidth + 3;
        if (newX + prev.radius > boardX && newX - prev.radius < boardX + hoop.backboardWidth &&
            newY + prev.radius > hoop.y - hoop.backboardHeight / 2 && newY - prev.radius < hoop.y + hoop.backboardHeight / 2) {
          newHasHitRim = true; newVelX *= -Constants.BOUNCE_ELASTICITY; newX = boardX - prev.radius;
        }

        if (!scoreCheckedRef.current && prev.vel.y > 0 && newY > hoop.y && prev.pos.y <= hoop.y &&
            newX > hoop.x && newX < hoop.x + hoop.rimWidth) {
          scoreCheckedRef.current = true;
          const isSwish = !newHasHitRim;
          let burstColor = isSwish ? '#10b981' : '#f97316';
          if (isDiamondball && isSwish) createBurst(hoop.x + hoop.rimWidth / 2, hoop.y + 25, burstColor, 'diamond');
          else if (isFireball && isSwish) createBurst(hoop.x + hoop.rimWidth / 2, hoop.y + 25, burstColor, 'fire');
          else createBurst(hoop.x + hoop.rimWidth / 2, hoop.y + 25, burstColor, 'normal');
          onScore(isSwish);
        }
        return { ...prev, pos: { x: newX, y: newY }, vel: { x: newVelX, y: newVelY }, angle: newAngle, hasHitRim: newHasHitRim, trail: newTrail };
      });
    }

    const nodes = netNodesRef.current;
    if (nodes.length > 0) {
      for (let r = 1; r < NET_ROWS; r++) {
        for (let c = 0; c < NET_COLS; c++) {
          const node = nodes[r][c];
          const ax = (node.originX - node.x) * NET_STIFFNESS;
          const ay = (node.originY - node.y) * NET_STIFFNESS;
          node.vx = (node.vx + ax) * NET_DAMPING; node.vy = (node.vy + ay) * NET_DAMPING;
          const dx = node.x - currentBallPos.x; const dy = node.y - currentBallPos.y;
          const dist = Math.hypot(dx, dy); const minDist = Constants.BALL_RADIUS + 3;
          if (dist < minDist) {
            const force = (minDist - dist) / minDist;
            node.x += (dx / dist) * force * 7; node.y += (dy / dist) * force * 7;
            node.vx += currentBallVel.x * 0.12; node.vy += currentBallVel.y * 0.12;
          }
          node.x += node.vx; node.y += node.vy;
        }
      }
    }
    requestRef.current = requestAnimationFrame(update);
  }, [ball, hoop, onScore, onMiss, resetBall, isFireball, isDiamondball, status, displayStreak]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(update);
    return () => { if (requestRef.current) cancelAnimationFrame(requestRef.current); };
  }, [update]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!isTimeoutProcessed.current && (status === GameStatus.IDLE || status === GameStatus.DRAGGING)) {
      const seconds = (timeLeft / 1000).toFixed(1);
      const progress = timeLeft / SHOT_TIMEOUT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const fontSize = 48 + (1 - progress) * 20; 
      ctx.font = `900 ${fontSize}px 'Inter', monospace`;
      const color = progress > 0.5 ? '#ffffff' : (progress > 0.2 ? '#facc15' : '#ef4444');
      ctx.fillStyle = color; ctx.globalAlpha = 0.8;
      if (progress < 0.2) { ctx.shadowBlur = 15; ctx.shadowColor = '#ef4444'; }
      ctx.fillText(`${seconds}s`, canvas.width / 2, 60);
      ctx.shadowBlur = 0; ctx.globalAlpha = 1.0;
    }

    if (displayStreak >= 5 && ball.trail.length > 0) {
      ball.trail.forEach((tPos, index) => {
        const progress = 1 - index / ball.trail.length;
        const opacity = progress * 0.5;
        const size = ball.radius * progress * (isFireball || isDiamondball ? 1.3 : 1.0);
        ctx.beginPath(); ctx.arc(tPos.x, tPos.y, size, 0, Math.PI * 2);
        if (isDiamondball) {
          const gradient = ctx.createRadialGradient(tPos.x, tPos.y, 0, tPos.x, tPos.y, size);
          gradient.addColorStop(0, `rgba(255, 255, 255, ${opacity})`);
          gradient.addColorStop(0.5, `rgba(34, 211, 238, ${opacity * 0.8})`);
          gradient.addColorStop(1, `rgba(59, 130, 246, 0)`);
          ctx.fillStyle = gradient;
        } else if (isFireball) {
          const gradient = ctx.createRadialGradient(tPos.x, tPos.y, 0, tPos.x, tPos.y, size);
          gradient.addColorStop(0, `rgba(254, 240, 138, ${opacity})`);
          gradient.addColorStop(0.5, `rgba(249, 115, 22, ${opacity * 0.8})`);
          gradient.addColorStop(1, `rgba(239, 68, 68, 0)`);
          ctx.fillStyle = gradient;
        } else { ctx.fillStyle = `rgba(249, 115, 22, ${opacity})`; }
        ctx.fill();
      });
    }

    particles.forEach(p => {
      ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.pos.x, p.pos.y, p.size, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1.0;

    ctx.fillStyle = Constants.BACKBOARD_COLOR;
    const boardX = hoop.x + hoop.rimWidth + 3; const boardY = hoop.y - hoop.backboardHeight / 2;
    ctx.fillRect(boardX, boardY, hoop.backboardWidth, hoop.backboardHeight);
    
    const nodes = netNodesRef.current;
    if (nodes.length > 0) {
      ctx.beginPath(); ctx.strokeStyle = Constants.NET_COLOR; ctx.lineWidth = 1.8;
      for (let c = 0; c < NET_COLS; c++) {
        ctx.moveTo(nodes[0][c].x, nodes[0][c].y);
        for (let r = 1; r < NET_ROWS; r++) ctx.lineTo(nodes[r][c].x, nodes[r][c].y);
      }
      for (let r = 1; r < NET_ROWS; r++) {
        ctx.moveTo(nodes[r][0].x, nodes[r][0].y);
        for (let c = 1; c < NET_COLS; c++) ctx.lineTo(nodes[r][c].x, nodes[r][c].y);
      }
      ctx.stroke();
    }
    ctx.beginPath(); ctx.lineWidth = Constants.RIM_THICKNESS; ctx.strokeStyle = Constants.RIM_COLOR;
    ctx.moveTo(hoop.x, hoop.y); ctx.lineTo(hoop.x + hoop.rimWidth, hoop.y); ctx.stroke();

    if (ball.isDragging && dragStart && currentMousePos) {
      const dx = dragStart.x - currentMousePos.x; const dy = dragStart.y - currentMousePos.y;
      let simX = ball.pos.x; let simY = ball.pos.y;
      let simVelX = dx * Constants.POWER_MULTIPLIER; let simVelY = dy * Constants.POWER_MULTIPLIER;
      const dots = getTrajectoryLength();
      for (let i = 0; i < dots; i++) {
        for(let s = 0; s < 3; s++) { simX += simVelX; simY += simVelY; simVelY += Constants.GRAVITY; }
        ctx.beginPath(); ctx.arc(simX, simY, Math.max(1.5, 5 * (1 - i / 20)), 0, Math.PI * 2);
        ctx.fillStyle = isDiamondball ? 'rgba(34, 211, 238, 0.8)' : (isFireball ? 'rgba(251, 191, 36, 0.8)' : 'rgba(249, 115, 22, 0.7)'); ctx.fill();
      }
    }

    ctx.save(); ctx.translate(ball.pos.x, ball.pos.y);
    if (isFireball || isDiamondball) {
      const flicker = Math.random() * 0.2 + 0.9;
      const glowGrad = ctx.createRadialGradient(0, 0, ball.radius * 0.5, 0, 0, ball.radius * 2.5);
      if (isDiamondball) {
        glowGrad.addColorStop(0, 'rgba(255, 255, 255, 0.4)'); glowGrad.addColorStop(0.4, 'rgba(34, 211, 238, 0.2)'); glowGrad.addColorStop(1, 'rgba(59, 130, 246, 0)');
      } else {
        glowGrad.addColorStop(0, 'rgba(251, 191, 36, 0.4)'); glowGrad.addColorStop(0.4, 'rgba(249, 115, 22, 0.2)'); glowGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      }
      ctx.beginPath(); ctx.arc(0, 0, ball.radius * 2.5 * flicker, 0, Math.PI * 2); ctx.fillStyle = glowGrad; ctx.fill();
    }
    ctx.rotate(ball.angle);
    const ballGrad = ctx.createRadialGradient(-ball.radius * 0.3, -ball.radius * 0.3, ball.radius * 0.1, 0, 0, ball.radius);
    if (isDiamondball) {
      ballGrad.addColorStop(0, '#ffffff'); ballGrad.addColorStop(0.4, '#22d3ee'); ballGrad.addColorStop(1, '#3b82f6');
    } else if (isFireball) {
      ballGrad.addColorStop(0, '#ffffff'); ballGrad.addColorStop(0.3, '#fde047'); ballGrad.addColorStop(0.7, '#f97316'); ballGrad.addColorStop(1, '#ef4444');
    } else {
      ballGrad.addColorStop(0, '#fb923c'); ballGrad.addColorStop(0.7, '#ea580c'); ballGrad.addColorStop(1, '#9a3412'); 
    }
    ctx.beginPath(); ctx.arc(0, 0, ball.radius, 0, Math.PI * 2); ctx.fillStyle = ballGrad; ctx.fill();
    ctx.strokeStyle = (isFireball || isDiamondball) ? 'rgba(255, 255, 255, 0.2)' : 'rgba(20, 10, 0, 0.8)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-ball.radius, 0); ctx.lineTo(ball.radius, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -ball.radius); ctx.lineTo(0, ball.radius); ctx.stroke();
    ctx.beginPath(); ctx.arc(ball.radius * 1.1, 0, ball.radius * 1.1, Math.PI * 0.65, Math.PI * 1.35); ctx.stroke();
    ctx.beginPath(); ctx.arc(-ball.radius * 1.1, 0, ball.radius * 1.1, -Math.PI * 0.35, Math.PI * 0.35); ctx.stroke();
    ctx.restore();
  }, [ball, hoop, dragStart, currentMousePos, particles, isFireball, isDiamondball, timeLeft, status, displayStreak, isTrailball]);

  useEffect(() => { draw(); }, [draw]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (ball.isFired || isTimeoutProcessed.current || status === GameStatus.START_MENU || status === GameStatus.MISSED) return;
    const rect = canvasRef.current?.getBoundingClientRect(); if (!rect) return;
    const x = e.clientX - rect.left; const y = e.clientY - rect.top;
    setBall(prev => ({ ...prev, isDragging: true })); setDragStart({ x, y }); setCurrentMousePos({ x, y });
    onStatusChange(GameStatus.DRAGGING);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!ball.isDragging || isTimeoutProcessed.current) return;
    const rect = canvasRef.current?.getBoundingClientRect(); if (!rect) return;
    setCurrentMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!ball.isDragging || !dragStart || !currentMousePos || isTimeoutProcessed.current) return;
    const dx = dragStart.x - currentMousePos.x; const dy = dragStart.y - currentMousePos.y;
    setBall(prev => ({
      ...prev, isDragging: false, isFired: true, vel: { x: dx * Constants.POWER_MULTIPLIER, y: dy * Constants.POWER_MULTIPLIER }
    }));
    setDragStart(null); setCurrentMousePos(null);
    onStatusChange(GameStatus.FIRED);
    resetTimerRef.current = window.setTimeout(() => { 
        if (!scoreCheckedRef.current) {
            setDisplayStreak(0); // Miss durumunda efekti anında sil
            onMiss('miss');
        }
        resetBall(); 
    }, 4000);
  };

  return <canvas ref={canvasRef} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} className="w-full h-[80vh] touch-none cursor-crosshair block" style={{ background: 'radial-gradient(circle at center, #1e293b 0%, #0f172a 100%)' }} />;
};

export default GameCanvas;
