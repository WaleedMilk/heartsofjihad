/** Short player-facing release notes shown in Settings > What's new. Newest first. Keep each line to one short sentence. Full detail lives in CHANGELOG.md. */
export interface ReleaseNotes {
    version: string;
    title: string;
    groups: Array<{
        name: string;
        items: string[];
    }>;
}
export declare const RELEASES: readonly ReleaseNotes[];
