export const VIDEO_FORMATS = ['video', 'audio', 'video_audio'] as const;

type VideoFormat = (typeof VIDEO_FORMATS)[number];

export function isVideoFormat(value: unknown): value is VideoFormat {
    return typeof value === 'string' && (VIDEO_FORMATS as readonly string[]).includes(value);
}

export default VideoFormat;
