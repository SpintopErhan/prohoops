
export interface Vector2D {
  x: number;
  y: number;
}

export interface Particle {
  pos: Vector2D;
  vel: Vector2D;
  life: number;
  color: string;
  size: number;
}

export interface Ball {
  pos: Vector2D;
  vel: Vector2D;
  radius: number;
  angle: number;
  isDragging: boolean;
  isFired: boolean;
  hasHitRim: boolean;
  trail: Vector2D[]; // Topun iz efektini saklamak için
}

export interface Hoop {
  x: number;
  y: number;
  rimWidth: number;
  backboardWidth: number;
  backboardHeight: number;
}

export enum GameStatus {
  START_MENU = 'START_MENU',
  IDLE = 'IDLE',
  DRAGGING = 'DRAGGING',
  FIRED = 'FIRED',
  SCORED = 'SCORED',
  MISSED = 'MISSED'
}

export interface GameState {
  score: number;
  highScore: number;
  status: GameStatus;
  feedback: string;
  streak: number;
  isSwish: boolean;
}
