import './style.css';
import './open/open.css';
/** The open world is the main game; the board-style war stays available at #board. */
const { boot, failed } = location.hash === '#board' ? await import('./board.ts') : await import('./open/play.ts');
boot().catch(failed);
