import VideoFormat from '@/shared/types/video-format.type';

export type LibraryFormat = VideoFormat;

export interface StoredFile {
    filename: string;
    size: number;
    createdAt: string;
}

/**
 * Metadata extracted by yt-dlp for one video.
 */
export interface ItemMetadata {
    extractorKey: string | null;
    mediaId: string | null;
    sourceUrl: string;
    title: string | null;
    description: string | null;
    uploader: string | null;
    uploaderUrl: string | null;
    extractor: string | null;
    duration: number | null;
    liveStatus: string | null;
    remoteThumbnail: string | null;
}

export interface LibraryItem extends Omit<ItemMetadata, 'extractorKey' | 'mediaId'> {
    id: string;
    /** Phase 2 will add 'image' and 'collection'. */
    kind: 'video';
    hasThumbnail: boolean;
    files: Partial<Record<LibraryFormat, StoredFile>>;
    createdAt: string;
    /** Last search or download. Retention counts from here. */
    updatedAt: string;
    expiresAt: string;
}

export interface QueryEntry {
    itemIds: string[];
    updatedAt: string;
}
