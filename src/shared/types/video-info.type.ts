export default interface VideoInfo {
    id: string | null;
    title: string | null;
    description: string | null;
    thumbnail: string | null;
    /** Canonical URL of this video (use it to download a single entry of a playlist). */
    webpage_url: string | null;
    /** URL originally requested by the user. */
    original_url: string | null;
    url: string | null;
    duration: number | null;
    extractor: string | null;
    extractor_key: string | null;
    uploader: string | null;
    uploader_url: string | null;
    /** not_live | is_live | is_upcoming | was_live | post_live */
    live_status: string | null;
}
