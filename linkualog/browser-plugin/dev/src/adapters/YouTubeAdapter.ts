export type VideoPage = { id: string; shorts: boolean };

export function getVideoPage(location: Location | URL): VideoPage | null {
  const { hostname, pathname, search } = location;
  if (!/(^|\.)(?:youtube|youtube-nocookie)\.com$/i.test(hostname)) return null;
  const path = pathname.match(/^\/(shorts|live|embed)\/([\w-]+)\/?$/);
  const id = path ? path[2] : /^\/watch\/?$/.test(pathname) ? new URLSearchParams(search).get('v') : null;
  return id && /^[\w-]+$/.test(id) ? { id, shorts: path?.[1] === 'shorts' } : null;
}

interface Player extends HTMLElement {
  getVideoData?(): { video_id?: string; title?: string };
}

const ACTIVE_SHORT = 'ytd-reel-video-renderer[is-active], ytm-reel-item-renderer[is-active], [is-active] #shorts-player';
const PLAYER = '#movie_player, #shorts-player, .html5-video-player';
const WATCH = 'ytd-watch-flexy:not([hidden]), ytd-watch-grid:not([hidden]), ytm-watch, #player-container-id';

function videoData(player: Player | null) {
  try { return player?.getVideoData?.(); } catch { return undefined; }
}

/** One instance per route. A reused player may still belong to the previous video. */
export class YouTubeAdapter {
  private videoEl: HTMLVideoElement | null = null;
  private playerEl: Player | null = null;
  private renderer: Element | null = null;

  constructor(readonly page: VideoPage) {}

  get platformName() {
    // Preserve the original per-platform storage keys.
    return this.page.shorts ? 'YouTube Shorts (Manual CC)' : 'YouTube';
  }

  get player() {
    const { shorts } = this.page;
    if (!this.playerEl?.isConnected || (shorts && !this.renderer?.matches(ACTIVE_SHORT)) ||
      this.renderer?.hasAttribute('hidden') || (this.renderer && !this.renderer.contains(this.playerEl))) {
      this.renderer = document.querySelector(shorts ? ACTIVE_SHORT : WATCH);
      if (!shorts) {
        const scope = this.renderer || document;
        // Inline previews use the same .html5-video-player and video classes.
        this.playerEl = scope.querySelector<Player>('#movie_player') ??
          this.renderer?.querySelector<Player>('#player-container-id .html5-video-player, #player .html5-video-player') ?? null;
      } else if (this.renderer) {
        this.playerEl = this.renderer.matches(PLAYER) ? this.renderer as Player : this.renderer.querySelector<Player>(PLAYER);
      } else {
        // Some mobile layouts omit is-active. Never operate on a preloaded neighbour.
        const players = Array.from(document.querySelectorAll<Player>(PLAYER));
        this.playerEl = players.find(el => videoData(el)?.video_id === this.page.id) ??
          players.find(el => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.top <= innerHeight / 2 && rect.bottom > innerHeight / 2;
          }) ?? null;
      }
      this.videoEl = null;
    }
    return this.playerEl;
  }

  get video() {
    const player = this.player;
    if (player?.classList.contains('ad-showing') || player?.classList.contains('ad-interrupting')) return null;
    const id = videoData(player)?.video_id;
    if (id && id !== this.page.id) return null;
    if (!this.videoEl?.isConnected || (player && !player.contains(this.videoEl))) {
      const scope = player || (this.page.shorts ? this.renderer : this.renderer?.matches('#player-container-id')
        ? this.renderer : this.renderer?.querySelector('#player-container-id, #player'));
      this.videoEl = scope?.querySelector<HTMLVideoElement>('video.html5-main-video') ??
        scope?.querySelector('video') ?? null;
    }
    return this.videoEl;
  }

  get title() {
    const data = videoData(this.player);
    return (data?.video_id === this.page.id && data.title?.trim()) ||
      (!this.page.shorts && document.querySelector('ytd-watch-metadata h1')?.textContent?.trim()) ||
      document.title.replace(/^\(\d+\)\s+/, '').replace(/ - YouTube$/, '').trim();
  }

  seekTo(time: number) {
    const video = this.video;
    if (!video || !Number.isFinite(time)) return;
    video.currentTime = Math.max(0, Math.min(time, video.duration || Infinity));
  }

  play() { this.video?.play()?.catch(() => {}); }
  pause() { this.video?.pause(); }
}
