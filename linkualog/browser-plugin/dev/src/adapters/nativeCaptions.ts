import type { YouTubeAdapter } from './YouTubeAdapter';
import type { Subtitle } from '../types';

// HTML5 tracks are independent of /api/timedtext. Only read loaded English
// tracks. Changing .mode to force a download also changes the viewer's CC state.
export function nativeCaptions(adapter: YouTubeAdapter): Subtitle[] {
  const video = adapter.video;
  if (!video) return [];
  for (const track of Array.from(video.textTracks)) {
    if (!['captions', 'subtitles'].includes(track.kind) || !/^en(?:[-_]|$)/i.test(track.language)) continue;
    const cues = Array.from(track.cues || [], cue => {
      const text = (cue as VTTCue).text?.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      return { start: cue.startTime, end: cue.endTime, text };
    }).filter(cue => cue.text && cue.end > cue.start);
    if (cues.length) return cues;
  }
  return [];
}
