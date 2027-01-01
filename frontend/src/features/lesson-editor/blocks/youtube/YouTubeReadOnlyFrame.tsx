/**
 * Compatibility re-export for the lesson-editor YouTube imports.
 *
 * The actual implementation lives in `shared/youtube/YouTubeReadOnlyFrame.tsx`
 * so both the lesson editor and question constructor/student renderer use one
 * iframe path (youtube-nocookie.com, no autoplay, allow-policy without
 * duplicate allowFullScreen).
 */
export {
  YouTubeReadOnlyFrame,
  buildYouTubeEmbedUrl,
  buildYouTubeIframeAllow,
  type YouTubeReadOnlyFrameProps,
  type YoutubeFrameData,
} from '@/shared/youtube/YouTubeReadOnlyFrame';
